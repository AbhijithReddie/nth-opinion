"use client";

import { voice } from "@/lib/voice/player";
import { useEffect, useMemo, useRef, useState } from "react";
import { getRoom } from "@/config/rooms";
import { useDebate } from "@/hooks/useDebate";
import { useRoomDemo } from "@/hooks/useRoomDemo";
import { offersReplay, ReplayClock, type DebateReplay } from "@/lib/replay";
import { DebateSample } from "./debate/DebateSample";
import { DebateView } from "./debate/DebateView";
import { DebateForm } from "./landing/DebateForm";
import { Hero } from "./landing/Hero";
import { DemoNotice, slowNoticeKind } from "./replay/DemoNotice";
import { ReplayBar } from "./replay/ReplayBar";

/**
 * The interactive part of the page: landing form on top, live debate below.
 * "Watch a demo" plays the recorded debate in a second useDebate, so a live
 * debate that is still starting (e.g. the server waking up) keeps going underneath.
 */
export function Arena() {
  const { state, running, slow, start, reset } = useDebate();
  const demo = useDebate();
  const recording = useRoomDemo<DebateReplay>("debate");
  const [clock, setClock] = useState<ReplayClock | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Bumped on "New debate" (or "Try this example") to remount the form with a fresh topic.
  const [form, setForm] = useState({ key: 0, topic: "" });
  const room = getRoom("debate");
  const startDebate = (topic: string, rounds: number, language = "english") => {
    voice.stop(); // starting a debate stops anything being read aloud
    start(topic, rounds, language);
  };

  // Errors before the first turn (rate limit, server down, bad input) belong next to the form.
  const earlyError = state.phase === "error" && state.turns.length === 0 ? state.error : null;
  const showDebate = state.phase !== "idle" && !earlyError;

  // A replay that's replaced or closed drops whatever it still had waiting to play.
  useEffect(() => () => clock?.dispose(), [clock]);
  // ?demo=1 (the offline page's links): play the recorded debate as soon as it has loaded, once.
  const autoDemoDone = useRef(false);

  const replayDemo = demo.replay; // stable (useCallback)
  const watchDemo = useMemo(
    () =>
      recording
        ? () => {
            const next = new ReplayClock();
            setClock(next);
            void replayDemo(recording, next);
          }
        : undefined,
    [recording, replayDemo],
  );
  useEffect(() => {
    if (!autoDemoDone.current && watchDemo && new URLSearchParams(window.location.search).has("demo")) {
      autoDemoDone.current = true;
      watchDemo();
    }
  }, [watchDemo]);

  function exitDemo() {
    demo.reset();
    setClock(null);
  }

  // Offer the demo when the AI or server is unavailable, or while the server is slow to answer.
  const offerOnError = watchDemo && offersReplay(state.errorCode) ? watchDemo : undefined;
  const slowNotice = slowNoticeKind(slow, !!watchDemo);
  let notice = null;
  if (earlyError && offerOnError) notice = <DemoNotice kind="offer" message={earlyError} onWatch={offerOnError} />;
  else if (slowNotice) notice = <DemoNotice kind={slowNotice} onWatch={watchDemo} />;

  function newDebate() {
    reset();
    setForm((f) => ({ key: f.key + 1, topic: "" }));
    window.scrollTo({ top: 0, behavior: "smooth" });
    // Wait for the remount, then put the cursor back in the topic box.
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  /** "Try this example": put the example topic in the form and bring it into view. */
  function tryExample() {
    setForm((f) => ({ key: f.key + 1, topic: room.example.fill.message }));
    document.getElementById("debate-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  return (
    <div>
      <div className="min-w-0">
        {clock && (
          <>
            <ReplayBar
              clock={clock}
              finished={demo.state.phase === "done"}
              onExit={exitDemo}
              example={recording?.source === "example"}
              className="sticky top-20 z-30 rounded-2xl border shadow-soft"
            />
            <div className="mt-8">
              <DebateView state={demo.state} onNewDebate={exitDemo} onRetry={exitDemo} demo />
            </div>
          </>
        )}
        {/* Hidden, not unmounted, during a replay: the typed topic and any live debate stay as they were. */}
        <div hidden={!!clock}>
          <Hero />
          <DebateForm
            key={form.key}
            initialTopic={form.topic}
            running={running}
            error={earlyError}
            notice={notice}
            onStart={startDebate}
            onWatchDemo={watchDemo}
            inputRef={inputRef}
          />
          {state.phase === "idle" && (
            <div className="mt-16">
              <DebateSample room={room} onTry={tryExample} />
            </div>
          )}
          {showDebate && (
            <div className="mt-14">
              <DebateView
                state={state}
                onNewDebate={newDebate}
                onRetry={() => startDebate(state.topic, state.rounds, state.language)}
                onWatchDemo={offerOnError}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
