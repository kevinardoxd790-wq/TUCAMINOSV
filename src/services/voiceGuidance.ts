const VOICE_PREF_KEY = "tcsv_waze_voice_enabled";

let cachedVoice: SpeechSynthesisVoice | null = null;
let lastSpokenText = "";
let lastSpokenAtMs = 0;

export function getVoiceEnabledPref(): boolean {
  const raw = localStorage.getItem(VOICE_PREF_KEY);
  return raw === null ? true : raw === "true";
}

export function setVoiceEnabledPref(enabled: boolean): void {
  localStorage.setItem(VOICE_PREF_KEY, enabled ? "true" : "false");
  if (!enabled && typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function pickBestSpanishVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const preferredOrder = [
    (v: SpeechSynthesisVoice) =>
      v.lang.toLowerCase().startsWith("es-sv") || v.lang.toLowerCase().startsWith("es-419"),
    (v: SpeechSynthesisVoice) =>
      v.lang.toLowerCase().startsWith("es-mx") && /natural|google|paulina|sabina|dalia/i.test(v.name),
    (v: SpeechSynthesisVoice) =>
      v.lang.toLowerCase().startsWith("es-us") || v.lang.toLowerCase().startsWith("es-mx"),
    (v: SpeechSynthesisVoice) =>
      v.lang.toLowerCase().startsWith("es") && /google|natural|monica|helena|jorge/i.test(v.name),
    (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith("es"),
  ];

  for (const matcher of preferredOrder) {
    const found = voices.find(matcher);
    if (found) {
      cachedVoice = found;
      return found;
    }
  }
  return null;
}

if (isSpeechSupported() && typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
  window.speechSynthesis.onvoiceschanged = () => {
    pickBestSpanishVoice();
  };
}

export function unlockVoiceAudio(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.getVoices();
    const silent = new SpeechSynthesisUtterance("");
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
  } catch {
    // ignore
  }
}

export function speakWazeInstruction(
  rawText: string,
  options?: { force?: boolean; interrupt?: boolean }
): void {
  if (!isSpeechSupported()) return;
  const text = rawText.trim();
  if (!text) return;

  const now = Date.now();
  if (!options?.force && text === lastSpokenText && now - lastSpokenAtMs < 18_000) {
    return;
  }

  lastSpokenText = text;
  lastSpokenAtMs = now;

  try {
    if (options?.interrupt) {
      window.speechSynthesis.cancel();
    }
    const utter = new SpeechSynthesisUtterance(text);
    const voice = cachedVoice || pickBestSpanishVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = "es-SV";
    }
    // Crisp, upbeat Waze-like Spanish cadence
    utter.rate = 1.06;
    utter.pitch = 1.04;
    utter.volume = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted platforms
  }
}

export function formatManeuverForVoice(instruction: string, distanceMeters?: number): string {
  const clean = instruction.trim().replace(/\.$/, "");
  if (typeof distanceMeters === "number" && distanceMeters >= 40) {
    if (distanceMeters < 1000) {
      const rounded = Math.max(50, Math.round(distanceMeters / 50) * 50);
      return `En ${rounded} metros, ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
    }
    const km = (distanceMeters / 1000).toFixed(1).replace(".0", "");
    return `En ${km} kilómetros, ${clean.charAt(0).toLowerCase()}${clean.slice(1)}.`;
  }
  return `${clean}.`;
}
