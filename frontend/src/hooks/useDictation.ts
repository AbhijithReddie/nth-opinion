"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { voice } from "@/lib/voice/player";
import { listen, type DictationSession } from "@/lib/voice/speechInput";

/**
 * Tap-to-talk for one text box: start/stop listening, the live transcript,
 * and a friendly error. Starting the mic stops any voice output.
 * `onText(text, final)` gets the transcript as it grows; the box decides what to do with it.
 */
export function useDictation(lang: string, onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<DictationSession | null>(null);
  const textRef = useRef(onText);
  useEffect(() => {
    textRef.current = onText;
  });

  const start = useCallback(() => {
    if (session.current) return; // already listening
    voice.stop(); // never talk over the user
    setError(null);
    setListening(true);
    session.current = listen({
      lang,
      onText: (text, final) => textRef.current(text, final),
      onEnd: (message) => {
        session.current = null;
        setListening(false);
        setError(message);
      },
    });
  }, [lang]);

  const stop = useCallback(() => session.current?.stop(), []);
  const cancel = useCallback(() => session.current?.cancel(), []);
  const toggle = useCallback(() => (session.current ? stop() : start()), [start, stop]);

  // Unmounting must not send or commit a pending hands-free transcript.
  useEffect(() => () => session.current?.cancel(), []);

  return { listening, error, start, toggle, stop, cancel, clearError: () => setError(null) };
}
