import { Router } from "express";
import { getProvider } from "../providers/index.js";
import { buildSystemPrompt } from "../persona.js";
import {
  tools,
  sanitizeElements,
  describeElements,
  sanitizeSections,
  describeSections,
  normalizeActions,
  fallbackText,
} from "../tools.js";
import { msg, pickLang } from "../i18n.js";

const MAX_HISTORY = 12;
const MAX_CHARS = 1000;

export const chatRouter = Router();

chatRouter.post("/chat", async (req, res, next) => {
  try {
    const { messages, pageElements, pageSections } = req.body || {};
    const lang = pickLang(req.body?.lang);
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "bad_request", message: msg(lang, "badMessages") });
    }
    // Cleans and trims the history.
    const clean = messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
      .slice(-MAX_HISTORY);
    if (!clean.length || clean.at(-1).role !== "user") {
      return res.status(400).json({ error: "bad_request", message: msg(lang, "lastNotUser") });
    }

    const elements = sanitizeElements(pageElements);
    const sections = sanitizeSections(pageSections);
    const provider = getProvider();
    const reply = await provider.chat({
      system: buildSystemPrompt({
        elementsText: describeElements(elements),
        sectionsText: describeSections(sections),
        lang,
      }),
      messages: clean,
      // set_language works on any page; the others need marked elements or sections.
      tools: elements.length || sections.length ? tools : tools.filter((tool) => tool.name === "set_language"),
      elements,
      sections,
      lang,
    });

    // Normalized response for the browser, whatever the provider.
    const { actions, emotion, alreadyInLang } = normalizeActions(reply.calls || [], elements, sections, lang);
    res.json({
      text: reply.text || fallbackText(actions, lang, alreadyInLang),
      emotion: emotion || (actions.length && reply.emotion === "neutral" ? "happy" : reply.emotion),
      actions,
    });
  } catch (error) {
    next(error);
  }
});
