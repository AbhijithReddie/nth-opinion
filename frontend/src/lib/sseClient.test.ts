import { afterEach, expect, it, vi } from "vitest";
import { streamSse, type StreamOptions } from "./sseClient";

function mockStream() {
  let enqueue!: (text: string) => void;
  const cancel = vi.fn();
  const onEvent = vi.fn();
  const request = new AbortController();
  vi.stubGlobal("fetch", vi.fn((_url: string, options: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const signal = options.signal!;
        signal.addEventListener("abort", () => controller.error(signal.reason), { once: true });
        enqueue = (text) => controller.enqueue(new TextEncoder().encode(text));
      },
      cancel,
    });
    return Promise.resolve(new Response(body));
  }));
  const options: StreamOptions<{ type: string }> = {
    body: {},
    path: "/api/test",
    signal: request.signal,
    eventTypes: new Set(["message", "done"]),
    finalEvents: new Set(["done"]),
    onEvent,
    messages: {
      unreachable: "Unreachable",
      slowStart: "Slow to connect",
      lost: "Connection lost",
      stalled: "No reply arrived",
      closedEarly: "Closed before done",
      http: () => "HTTP error",
    },
  };
  return { send: (text: string) => enqueue(text), cancel, onEvent, options };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("times out while the connection sends only heartbeats", async () => {
  vi.useFakeTimers();
  const { send, options } = mockStream();
  const finished = expect(streamSse(options)).rejects.toMatchObject({ message: "No reply arrived", code: "timeout" });
  for (let i = 0; i < 3; i++) {
    await vi.advanceTimersByTimeAsync(15_000);
    send(": ping\n\n");
  }
  await vi.advanceTimersByTimeAsync(15_000);
  await finished;
});

it("resets the deadline on recognized events and stops reading after done", async () => {
  vi.useFakeTimers();
  const { send, cancel, onEvent, options } = mockStream();
  const finished = streamSse(options);
  await vi.advanceTimersByTimeAsync(45_000);
  send('event: message\ndata: {"text":"hello"}\n\n');
  await vi.advanceTimersByTimeAsync(45_000);
  send("event: done\ndata: {}\n\nevent: message\ndata: {}\n\n");
  await finished;
  expect(onEvent.mock.calls).toEqual([[{ type: "message", text: "hello" }], [{ type: "done" }]]);
  await vi.advanceTimersByTimeAsync(0);
  expect(cancel).toHaveBeenCalledOnce();
});
