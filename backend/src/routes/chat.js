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

const MAX_HISTORY = 12;
const MAX_CHARS = 1000;

export const chatRouter = Router();

chatRouter.post("/chat", async (req, res, next) => {
  try {
    const { messages, pageElements, pageSections } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "bad_request", message: "Envía { messages: [...] }." });
    }
    // Limpia y recorta el historial.
    const clean = messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
      .slice(-MAX_HISTORY);
    if (!clean.length || clean.at(-1).role !== "user") {
      return res.status(400).json({ error: "bad_request", message: "El último mensaje debe ser del usuario." });
    }

    const elements = sanitizeElements(pageElements);
    const sections = sanitizeSections(pageSections);
    const provider = getProvider();
    const reply = await provider.chat({
      system: buildSystemPrompt({
        elementsText: describeElements(elements),
        sectionsText: describeSections(sections),
      }),
      messages: clean,
      tools: elements.length || sections.length ? tools : [],
      elements,
      sections,
    });

    // Respuesta normalizada para el navegador, sin importar el proveedor.
    const { actions, emotion } = normalizeActions(reply.calls || [], elements, sections);
    res.json({
      text: reply.text || fallbackText(actions),
      emotion: emotion || (actions.length && reply.emotion === "neutral" ? "happy" : reply.emotion),
      actions,
    });
  } catch (error) {
    next(error);
  }
});
