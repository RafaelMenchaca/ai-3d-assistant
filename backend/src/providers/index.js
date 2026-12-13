// Elige el proveedor de IA según AI_PROVIDER.
// Para agregar otro (Anthropic, Gemini, local): crea un archivo con chat, speak y transcribe
// y regístralo aquí.
import * as openai from "./openai.js";
import * as mock from "./mock.js";

const providers = { openai, mock };

export function getProvider() {
  const name = (process.env.AI_PROVIDER || "openai").toLowerCase();
  const provider = providers[name];
  if (!provider) throw new Error(`Proveedor de IA desconocido: ${name}. Opciones: ${Object.keys(providers).join(", ")}`);
  return { name, ...provider };
}
