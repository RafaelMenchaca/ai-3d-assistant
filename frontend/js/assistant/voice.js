// Voice: text to speech (OpenAI or the browser voice), approximate lip-sync and microphone.

const STORAGE_KEY = "aia-audio";
const VOICES_WAIT_MS = 1500;
const VOICES_QUIET_MS = 150;

// Browser voices: prefer these female voices (matched by name, in this order) for each language.
const FEMALE_VOICES = {
  en: ["Jenny", "Aria", "Zira", "Samantha", "Google US English", "Female"],
  es: ["Sabina", "Dalia", "Paulina", "Helena", "Monica", "Google español"],
};
// Voices to skip. Whole words, so "Female" doesn't count as "Male".
const MALE_VOICE = /\b(david|mark|guy|raul|jorge|male)\b/i;
// Lowercase and without accents, so "Raúl" and "Mónica" also match.
const plain = (text = "") => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * @param {object} opts
 * @param {string|null} opts.apiBase
 * @param {{ setRate(rate: number): void }} opts.avatar
 * @param {"en"|"es"} [opts.lang]          language of the voice and the microphone
 * @param {(key: string) => string} opts.t  text in the current language, for the friendly errors
 */
export function createVoice({ apiBase, avatar, lang = "en", t }) {
  let enabled = localStorage.getItem(STORAGE_KEY) === "on";
  let audioCtx = null;
  let current = null; // { stop() }
  // Without a server (apiBase null) the browser voice is used directly; same if /api/tts fails once.
  let serverVoiceWorks = apiBase !== null;
  let voicesSettled = false; // the browser's voice list has finished loading

  function setEnabled(value) {
    enabled = Boolean(value);
    localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    if (!enabled) stop();
  }

  function stop() {
    current?.stop();
    current = null;
    avatar.setRate(1);
  }

  /** Approximate lip-sync: the volume speeds up or slows down the talking animation. */
  function followVolume(audioEl) {
    try {
      audioCtx ??= new AudioContext();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const source = audioCtx.createMediaElementSource(audioEl);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyser.connect(audioCtx.destination);
      const data = new Uint8Array(analyser.fftSize);
      let raf = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        const volume = Math.sqrt(sum / data.length); // 0..~0.5
        avatar.setRate(0.25 + Math.min(1, volume * 4) * 1.75);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(raf);
        source.disconnect();
        analyser.disconnect();
        avatar.setRate(1);
      };
    } catch {
      return () => avatar.setRate(1);
    }
  }

  async function speakWithServer(text) {
    const res = await fetch(`${apiBase}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
    });
    if (!res.ok) throw new Error(`tts ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    const stopLipSync = followVolume(audio);
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        stopLipSync();
        URL.revokeObjectURL(url);
      };
      current = {
        stop() {
          audio.pause();
          cleanup();
          resolve();
        },
      };
      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error("audio"));
      };
      audio.play().catch((error) => {
        cleanup();
        reject(error);
      });
    });
  }

  function browserVoice() {
    const voices = speechSynthesis.getVoices();
    const preferred = lang === "es" ? /es[-_](MX|US|419)/i : /en[-_]US/i;
    const inLang = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang));
    const female = inLang.filter((v) => !MALE_VOICE.test(plain(v.name)));
    // Known female voices first, in FEMALE_VOICES order; same name, the preferred region wins.
    for (const name of FEMALE_VOICES[lang] || []) {
      const matches = female.filter((v) => plain(v.name).includes(plain(name)));
      const match = matches.find((v) => preferred.test(v.lang)) || matches[0];
      if (match) return match;
    }
    // Otherwise the previous logic, still skipping male voices when there is any other.
    for (const list of [female, inLang]) {
      const match = list.find((v) => preferred.test(v.lang)) || list[0];
      if (match) return match;
    }
    return null;
  }

  /**
   * Chrome fills getVoices() late and in steps (online voices first, then the system ones).
   * The first time, waits until voiceschanged stays quiet for VOICES_QUIET_MS (at most VOICES_WAIT_MS).
   */
  function voicesReady() {
    if (voicesSettled) return Promise.resolve();
    return new Promise((resolve) => {
      let quiet = 0;
      const finish = () => {
        clearTimeout(quiet);
        clearTimeout(cap);
        speechSynthesis.removeEventListener("voiceschanged", restart);
        voicesSettled = speechSynthesis.getVoices().length > 0;
        resolve();
      };
      const restart = () => {
        clearTimeout(quiet);
        quiet = setTimeout(finish, VOICES_QUIET_MS);
      };
      const cap = setTimeout(finish, VOICES_WAIT_MS);
      speechSynthesis.addEventListener("voiceschanged", restart);
      if (speechSynthesis.getVoices().length) restart();
    });
  }

  async function speakWithBrowser(text) {
    if (!("speechSynthesis" in window)) throw new Error("no speechSynthesis");
    await voicesReady();
    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "es" ? "es-MX" : "en-US";
      utterance.voice = browserVoice();
      utterance.pitch = 1.3; // slightly higher-pitched, more "anime"
      utterance.rate = 1.05;
      // No access to the volume: the mouth moves with each word.
      utterance.onboundary = () => {
        avatar.setRate(1.6);
        setTimeout(() => avatar.setRate(0.8), 140);
      };
      utterance.onend = () => {
        avatar.setRate(1);
        resolve();
      };
      utterance.onerror = (event) => {
        avatar.setRate(1);
        if (event.error === "interrupted" || event.error === "canceled") resolve();
        else reject(new Error(event.error));
      };
      current = { stop: () => speechSynthesis.cancel() };
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    });
  }

  /** Says the text out loud. Resolves when it finishes. */
  async function speak(text) {
    stop();
    if (serverVoiceWorks) {
      try {
        await speakWithServer(text);
        return "server";
      } catch (error) {
        console.warn("[assistant] server voice not available, using the browser voice", error);
        serverVoiceWorks = false;
      }
    }
    await speakWithBrowser(text);
    return "browser";
  }

  // ---------- Microphone ----------
  let recorder = null;
  let chunks = [];

  function pickMimeType() {
    const options = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    return options.find((type) => window.MediaRecorder?.isTypeSupported?.(type)) || "";
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      throw Object.assign(new Error("unsupported"), { friendly: t("micUnsupported") });
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw Object.assign(new Error("denied"), { friendly: t("micDenied") });
    }
    const mimeType = pickMimeType();
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    recorder.start();
  }

  /** Stops recording and returns the transcribed text. */
  function stopRecording() {
    return new Promise((resolve, reject) => {
      if (!recorder) return resolve("");
      const rec = recorder;
      recorder = null;
      rec.onstop = async () => {
        rec.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        try {
          const res = await fetch(`${apiBase}/stt?lang=${lang}`, {
            method: "POST",
            headers: { "Content-Type": blob.type.split(";")[0] || "audio/webm" },
            body: blob,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw Object.assign(new Error(data.error || "stt"), { friendly: data.message });
          resolve(data.text || "");
        } catch (error) {
          error.friendly ??= t("sttFailed");
          reject(error);
        }
      };
      rec.stop();
    });
  }

  function cancelRecording() {
    if (!recorder) return;
    recorder.onstop = () => recorder?.stream.getTracks().forEach((t) => t.stop());
    recorder.stream.getTracks().forEach((t) => t.stop());
    recorder.stop();
    recorder = null;
  }

  return {
    get enabled() {
      return enabled;
    },
    get recording() {
      return Boolean(recorder);
    },
    get lang() {
      return lang;
    },
    setEnabled,
    /** Changes the language of the voice and the microphone (takes effect on the next phrase). */
    setLanguage(value) {
      lang = value;
    },
    speak,
    stop,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
