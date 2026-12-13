// Carga del manifest y de los frames del avatar.
// Si falta un frame (o una animación completa), se usa el placeholder dibujado en canvas.

/** Carga manifest.json y resuelve basePath relativo a la ubicación del manifest. */
export async function loadManifest(manifestUrl) {
  const absoluteUrl = new URL(manifestUrl, document.baseURI);
  const res = await fetch(absoluteUrl);
  if (!res.ok) throw new Error(`No se pudo cargar el manifest (${res.status}): ${absoluteUrl}`);
  const manifest = await res.json();
  const base = new URL(manifest.basePath || "frames", absoluteUrl).href.replace(/\/?$/, "/");
  return { ...manifest, baseUrl: base };
}

const pad = (n) => String(n).padStart(4, "0");

export class FrameStore {
  /**
   * @param {object} manifest  manifest ya cargado (con baseUrl)
   * @param {{ width: number, height: number }} target  tamaño en píxeles al que se decodifican los frames
   */
  constructor(manifest, target) {
    this.manifest = manifest;
    this.target = target;
    this.cache = new Map(); // name -> Array<ImageBitmap | null>  (null = placeholder)
    this.pending = new Map(); // name -> Promise
    this.destroyed = false;
  }

  count(name) {
    return this.manifest.animations[name]?.frames ?? 1;
  }

  frameUrl(name, index) {
    const ext = this.manifest.format || "webp";
    return `${this.manifest.baseUrl}${name}/${name}_${pad(index + 1)}.${ext}`;
  }

  /** Frame listo para dibujar, o null si hay que usar el placeholder. */
  get(name, index) {
    return this.cache.get(name)?.[index] ?? null;
  }

  isLoaded(name) {
    return this.cache.has(name);
  }

  /** true si la animación tiene al menos un frame real. */
  hasRealFrames(name) {
    return (this.cache.get(name) || []).some(Boolean);
  }

  /** Carga una animación (una sola vez). Nunca falla: lo que no carga queda como placeholder. */
  ensure(name) {
    if (this.cache.has(name)) return Promise.resolve();
    if (!this.pending.has(name)) {
      const job = this.#load(name).then((frames) => {
        if (this.destroyed) return frames.forEach((f) => f?.close?.());
        this.cache.set(name, frames);
        this.pending.delete(name);
      });
      this.pending.set(name, job);
    }
    return this.pending.get(name);
  }

  async #load(name) {
    const total = this.count(name);
    const frames = new Array(total).fill(null);
    // Si el primer frame no existe, toda la animación es placeholder (evita cientos de 404).
    frames[0] = await this.#fetchBitmap(this.frameUrl(name, 0));
    if (!frames[0]) return frames;
    const rest = await Promise.all(
      Array.from({ length: total - 1 }, (_, i) => this.#fetchBitmap(this.frameUrl(name, i + 1)))
    );
    rest.forEach((bitmap, i) => (frames[i + 1] = bitmap));
    return frames;
  }

  async #fetchBitmap(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      // Se decodifica ya al tamaño de pantalla para no guardar imágenes enormes en memoria.
      return await createImageBitmap(blob, {
        resizeWidth: this.target.width,
        resizeHeight: this.target.height,
        resizeQuality: "high",
      });
    } catch {
      return null;
    }
  }

  destroy() {
    this.destroyed = true;
    for (const frames of this.cache.values()) frames.forEach((f) => f?.close?.());
    this.cache.clear();
  }
}
