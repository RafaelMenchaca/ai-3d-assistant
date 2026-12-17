// Loads the manifest and the avatar frames.
// If a frame (or a whole animation) is missing, the placeholder drawn on canvas is used.

/** Loads manifest.json and resolves basePath relative to the manifest's location. */
export async function loadManifest(manifestUrl) {
  const absoluteUrl = new URL(manifestUrl, document.baseURI);
  const res = await fetch(absoluteUrl);
  if (!res.ok) throw new Error(`Could not load the manifest (${res.status}): ${absoluteUrl}`);
  const manifest = await res.json();
  const base = new URL(manifest.basePath || "frames", absoluteUrl).href.replace(/\/?$/, "/");
  return { ...manifest, baseUrl: base };
}

const pad = (n) => String(n).padStart(4, "0");

export class FrameStore {
  /**
   * @param {object} manifest  manifest already loaded (with baseUrl)
   * @param {{ width: number, height: number }} target  size in pixels the frames are decoded to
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

  /** Frame ready to draw, or null if the placeholder must be used. */
  get(name, index) {
    return this.cache.get(name)?.[index] ?? null;
  }

  isLoaded(name) {
    return this.cache.has(name);
  }

  /** true if the animation has at least one real frame. */
  hasRealFrames(name) {
    return (this.cache.get(name) || []).some(Boolean);
  }

  /** Loads an animation (only once). Never fails: whatever doesn't load stays as placeholder. */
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
    // If the first frame doesn't exist, the whole animation is placeholder (avoids hundreds of 404s).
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
      // Decoded right at the on-screen size to avoid keeping huge images in memory.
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
