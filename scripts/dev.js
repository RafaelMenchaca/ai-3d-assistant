// Arranca backend y frontend a la vez (funciona en Windows, macOS y Linux).
// Ctrl+C detiene los dos.
import { spawn } from "node:child_process";

const processes = [
  { name: "backend ", color: "\x1b[36m", args: ["run", "dev", "--prefix", "backend"] },
  { name: "frontend", color: "\x1b[35m", args: ["run", "dev", "--prefix", "frontend"] },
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
