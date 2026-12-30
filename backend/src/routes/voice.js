import express, { Router } from "express";
import { getProvider } from "../providers/index.js";
import { msg, pickLang } from "../i18n.js";

const MAX_TTS_CHARS = 600;

export const voiceRouter = Router();

// Text to speech: { text, lang } -> audio/wav (the provider decides the type)
voiceRouter.post("/tts", async (req, res, next) => {
  try {
    const lang = pickLang(req.body?.lang);
    const text = String(req.body?.text || "").trim().slice(0, MAX_TTS_CHARS);
    if (!text) return res.status(400).json({ error: "bad_request", message: msg(lang, "sendText") });
    const { audio, contentType } = await getProvider().speak({ text, lang });
    res.set("Content-Type", contentType).set("Cache-Control", "no-store").send(audio);
  } catch (error) {
    next(error);
  }
});

// Speech to text: body = recorded audio (audio/webm, audio/ogg, audio/mp4…), ?lang=en|es -> { text }
voiceRouter.post(
  "/stt",
  express.raw({ type: ["audio/*", "video/webm", "application/octet-stream"], limit: "8mb" }),
  async (req, res, next) => {
    try {
      const lang = pickLang(req.query.lang);
      if (!Buffer.isBuffer(req.body) || req.body.length < 500) {
        return res.status(400).json({ error: "bad_request", message: msg(lang, "heardNothing") });
      }
      const contentType = (req.get("content-type") || "audio/webm").split(";")[0];
      const { text } = await getProvider().transcribe({ audio: req.body, contentType, lang });
      res.json({ text });
    } catch (error) {
      next(error);
    }
  }
);
