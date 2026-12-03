/** Tap-to-talk using the browser's speech recognition service. */

type RecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechInputSupported = () => recognitionClass() !== null;

const NOTHING_HEARD_MS = 8000;
const START_TIMEOUT_MS = 20_000;
const NO_RESULT_MS = 15_000;
const FINAL_RESULT_MS = 2500;

export interface ListenOptions {
  lang: string;
  /** The transcript so far. A successful session also emits a final result. */
  onText: (transcript: string, final: boolean) => void;
  /** Listening ended, with a friendly error if it didn't succeed. */
  onEnd: (error: string | null) => void;
}

export interface DictationSession {
  stop: () => void;
  cancel: () => void;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser's site settings to use voice input.",
  "service-not-allowed": "This browser blocked its speech service. Try another supported browser or type your message.",
  "no-speech": "Didn't catch anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found. Check that one is connected.",
  network: "Voice input could not reach your browser's speech service. Try again or type your message.",
  "language-not-supported": "This browser can't recognise that language. Try a different speaking language.",
};

/** Start one utterance. Let the recognizer own the microphone and detect the end of speech. */
export function listen({ lang, onText, onEnd }: ListenOptions): DictationSession | null {
  const Recognition = recognitionClass();
  if (!Recognition) {
    onEnd("Voice input isn't supported in this browser.");
    return null;
  }

  let rec: Recognition;
  try {
    rec = new Recognition();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;
  } catch {
    onEnd("Voice input couldn't start. Please try again.");
    return null;
  }

  let latest = "";
  let finalResult = false;
  let ended = false;
  let stopping = false;
  let timer: ReturnType<typeof setTimeout>;

  function finish(error: string | null, cancelled = false) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    rec.onstart = rec.onspeechstart = rec.onend = rec.onerror = rec.onresult = null;
    if (error || cancelled) {
      try {
        rec.abort();
      } catch {
        // The browser may have already closed the recognition session.
      }
    }
    onEnd(error);
    if (!cancelled && !error && finalResult && latest) onText(latest, true);
  }

  function stop() {
    if (ended || stopping) return;
    stopping = true;
    clearTimeout(timer);
    try {
      rec.stop();
      if (!ended) timer = setTimeout(() => finish(latest ? null : ERRORS["no-speech"], true), FINAL_RESULT_MS);
    } catch {
      finish("Voice input stopped unexpectedly. Please try again.");
    }
  }

  rec.onstart = () => {
    if (stopping) return;
    clearTimeout(timer);
    timer = setTimeout(() => finish(ERRORS["no-speech"]), NOTHING_HEARD_MS);
  };
  rec.onspeechstart = () => {
    if (stopping) return;
    clearTimeout(timer);
    timer = setTimeout(stop, NO_RESULT_MS);
  };
  rec.onresult = (e) => {
    const results = Array.from(e.results);
    const transcript = results.map((result) => result[0]?.transcript.trim() ?? "").filter(Boolean).join(" ").replace(/\s+/g, " ");
    if (!transcript) return;
    latest = transcript;
    finalResult = results.every((result) => result.isFinal);
    onText(latest, false);
    if (!stopping) {
      clearTimeout(timer);
      timer = setTimeout(stop, finalResult ? FINAL_RESULT_MS : NO_RESULT_MS);
    }
  };
  rec.onerror = ({ error }) => {
    finish(error === "aborted" ? null : ERRORS[error] ?? "Voice input stopped unexpectedly. Please try again.", error === "aborted");
  };
  rec.onend = () => finish(latest || stopping ? null : ERRORS["no-speech"]);

  timer = setTimeout(() => finish("Voice input couldn't start. Check your browser's microphone permission and try again."), START_TIMEOUT_MS);
  try {
    rec.start();
  } catch {
    finish("Voice input couldn't start. Please try again.");
  }
  return ended ? null : { stop, cancel: () => finish(null, true) };
}
