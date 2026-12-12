// Arranca backend y frontend a la vez (funciona en Windows, macOS y Linux).
// Ctrl+C detiene los dos.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

// Antes de arrancar, revisa que estén instaladas las dependencias del backend.
const backendRequire = createRequire(new URL("../backend/package.json", import.meta.url));
const backendPkg = backendRequire("./package.json");
const missing = Object.keys(backendPkg.dependencies || {}).filter((dep) => {
  try {
    backendRequire.resolve(dep);
    return false;
  } catch {
    return true;
  }
});
if (missing.length) {
  console.error(`\nFaltan dependencias del backend: ${missing.join(", ")}`);
  console.error("Corre  npm install  en la carpeta raíz del proyecto y luego  npm run dev  otra vez.\n");
  process.exit(1);
}

const processes = [
  { name: "backend ", color: "\x1b[36m", args: ["run", "dev", "-w", "backend"] },
  { name: "frontend", color: "\x1b[35m", args: ["run", "dev", "-w", "frontend"] },
].map(({ name, color, args }) => {
  const child = spawn("npm", args, { shell: true, stdio: ["ignore", "pipe", "pipe"] });
  const prefix = `${color}[${name}]\x1b[0m `;
  const write = (stream) => (chunk) =>
    chunk
      .toString()
      .split(/\r?\n/)
      .filter(Boolean)
      .forEach((line) => stream.write(prefix + line + "\n"));
  child.stdout.on("data", write(process.stdout));
  child.stderr.on("data", write(process.stderr));
  child.on("exit", (code) => console.log(`${prefix}terminó (código ${code})`));
  return child;
});

const stopAll = () => {
  processes.forEach((child) => child.kill());
  process.exit(0);
};
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);
