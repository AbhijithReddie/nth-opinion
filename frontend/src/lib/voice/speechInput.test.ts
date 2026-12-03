import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listen, type ListenOptions } from "./speechInput";

type Result = { isFinal: boolean; 0: { transcript: string }; length: number };

class MockRecognition {
  static current: MockRecognition;
  static fail = false;
  onstart: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onresult: ((event: { results: Result[] }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    if (MockRecognition.fail) throw new Error("Recognition could not start");
    this.onstart?.();
  }
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    MockRecognition.current = this;
  }
}

function result(transcript: string, isFinal = true): Result {
  return { 0: { transcript }, length: 1, isFinal };
}

function begin(options: Partial<ListenOptions> = {}) {
  const onText = vi.fn();
  const onEnd = vi.fn();
  const session = listen({ lang: "en-IN", onText, onEnd, ...options });
  return { session, onText, onEnd, recognizer: MockRecognition.current };
}

beforeEach(() => {
  vi.useFakeTimers();
  MockRecognition.fail = false;
  vi.stubGlobal("window", { webkitSpeechRecognition: MockRecognition });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("browser speech recognition", () => {
  it("replaces interim results and joins segments without duplicating words", () => {
    const { recognizer, onText, onEnd } = begin();
    recognizer.onresult?.({ results: [result("hello"), result("wor", false)] });
    recognizer.onresult?.({ results: [result("hello"), result("world")] });
    recognizer.onend?.();
    expect(onText.mock.calls).toEqual([["hello wor", false], ["hello world", false], ["hello world", true]]);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps the interim preview and never sends a final result after cancellation", () => {
    const { session, recognizer, onText, onEnd } = begin();
    recognizer.onresult?.({ results: [result("draft", false)] });
    session?.cancel();
    recognizer.onend?.();
    expect(onText.mock.calls).toEqual([["draft", false]]);
    expect(recognizer.abort).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("lets manual stop receive the browser's final result", () => {
    const { session, recognizer, onText } = begin();
    session?.stop();
    session?.stop();
    recognizer.onresult?.({ results: [result("manual stop")] });
    recognizer.onend?.();
    expect(recognizer.stop).toHaveBeenCalledOnce();
    expect(onText).toHaveBeenLastCalledWith("manual stop", true);
  });

  it("returns control on permission and startup failures", () => {
    const { recognizer, onEnd, onText } = begin();
    recognizer.onerror?.({ error: "not-allowed" });
    recognizer.onend?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("Microphone access is blocked"));
    expect(onText).not.toHaveBeenCalled();
    MockRecognition.fail = true;
    const failed = begin();
    expect(failed.session).toBeNull();
    expect(failed.onEnd).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("couldn't start"));
  });

  it("ends a silent session and never emits a final transcript on silence", () => {
    const { onEnd, onText, recognizer } = begin();
    vi.advanceTimersByTime(8000);
    expect(recognizer.abort).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("Didn't catch anything"));
    expect(onText).not.toHaveBeenCalled();
  });
});
