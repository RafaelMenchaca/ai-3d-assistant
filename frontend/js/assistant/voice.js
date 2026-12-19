// Voice: text to speech (OpenAI or the browser voice), approximate lip-sync and microphone.

const STORAGE_KEY = "aia-audio";

export function createVoice({ apiBase, avatar }) {
  let enabled = localStorage.getItem(STORAGE_KEY) === "on";
  let audioCtx = null;
  let current = null; // { stop() }
  // Without a server (apiBase null) the browser voice is used directly; same if /api/tts fails once.
  let serverVoiceWorks = apiBase !== null;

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
      body: JSON.stringify({ text }),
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
    return (
      voices.find((v) => /es[-_](MX|US|419)/i.test(v.lang)) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith("es")) ||
      null
    );
  }

  function speakWithBrowser(text) {
    if (!("speechSynthesis" in window)) return Promise.reject(new Error("no speechSynthesis"));
    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "es-MX";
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
      throw Object.assign(new Error("unsupported"), { friendly: "Tu navegador no me deja usar el micrófono. Escríbeme abajo." });
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw Object.assign(new Error("denied"), {
        friendly: "No tengo permiso para usar tu micrófono. Puedes activarlo en el candado de la barra de direcciones, o escribirme abajo.",
      });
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
          const res = await fetch(`${apiBase}/stt`, {
            method: "POST",
            headers: { "Content-Type": blob.type.split(";")[0] || "audio/webm" },
            body: blob,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw Object.assign(new Error(data.error || "stt"), { friendly: data.message });
          resolve(data.text || "");
        } catch (error) {
          error.friendly ??= "No pude entender el audio. Intenta otra vez o escríbeme.";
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
    setEnabled,
    speak,
    stop,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
