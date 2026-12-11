// Revisa frontend/avatar/frames contra frontend/avatar/manifest.json.
// Uso: npm run check-frames
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const AVATAR_DIR = join(ROOT, "frontend", "avatar");
const manifest = JSON.parse(await readFile(join(AVATAR_DIR, "manifest.json"), "utf8"));
const framesDir = join(AVATAR_DIR, manifest.basePath || "frames");
const ext = manifest.format || "webp";
const expected = manifest.frameSize || { width: 768, height: 1024 };

/** Lee ancho y alto de un PNG o WebP sin dependencias. */
function imageSize(buf) {
  if (buf.toString("ascii", 1, 4) === "PNG") {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

let problems = 0;
console.log(`Frames en ${framesDir}`);
console.log(`Formato esperado: .${ext}, ${expected.width} x ${expected.height}\n`);

for (const [name, anim] of Object.entries(manifest.animations)) {
  const dir = join(framesDir, name);
  const wanted = Array.from({ length: anim.frames }, (_, i) => `${name}_${String(i + 1).padStart(4, "0")}.${ext}`);
  const present = existsSync(dir) ? (await readdir(dir)).filter((f) => !f.startsWith(".")) : [];

  if (present.length === 0) {
    console.log(`  ${name.padEnd(6)} placeholder (sin imágenes, ${anim.frames} esperadas)`);
    continue;
  }
  const missing = wanted.filter((f) => !present.includes(f));
  const extra = present.filter((f) => !wanted.includes(f));
  const wrongSize = [];
  for (const file of wanted.filter((f) => present.includes(f))) {
    const size = imageSize(await readFile(join(dir, file)));
    if (!size) wrongSize.push(`${file} (formato no reconocido)`);
    else if (size.width !== expected.width || size.height !== expected.height) {
      wrongSize.push(`${file} (${size.width} x ${size.height})`);
    }
  }
  const ok = !missing.length && !extra.length && !wrongSize.length;
  console.log(`  ${name.padEnd(6)} ${ok ? "OK" : "REVISAR"} (${anim.frames - missing.length}/${anim.frames})`);
  if (missing.length) console.log(`         faltan: ${missing.join(", ")}`);
  if (extra.length) console.log(`         sobran: ${extra.join(", ")}`);
  if (wrongSize.length) console.log(`         tamaño distinto: ${wrongSize.join(", ")}`);
  if (!ok) problems++;
}

const anchor = manifest.handAnchor;
if (anchor && (anchor.x > expected.width || anchor.y > expected.height)) {
  console.log(`\n  handAnchor (${anchor.x}, ${anchor.y}) está fuera del frame.`);
  problems++;
}

console.log(problems ? `\n${problems} problema(s) encontrados.` : "\nTodo en orden.");
process.exitCode = problems ? 1 : 0;
