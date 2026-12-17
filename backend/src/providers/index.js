// Picks the AI provider based on AI_PROVIDER.
// To add another one (Anthropic, Gemini, local): create a file with chat, speak and transcribe
// and register it here.
import * as openai from "./openai.js";
import * as mock from "./mock.js";

const providers = { openai, mock };

export function getProvider() {
  const name = (process.env.AI_PROVIDER || "openai").toLowerCase();
  const provider = providers[name];
  if (!provider) throw new Error(`Unknown AI provider: ${name}. Options: ${Object.keys(providers).join(", ")}`);
  return { name, ...provider };
}
