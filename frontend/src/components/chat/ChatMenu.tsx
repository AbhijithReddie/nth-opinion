"use client";

import { useCallback, useId, useRef, useState } from "react";
import { useDismiss } from "@/hooks/useDismiss";
import { MoreIcon, PencilIcon, PlayIcon, TrashIcon } from "../icons";

/** The chat header's "⋮" menu: edit the room setup, watch the demo replay (if the room has one), clear the chat. */
export function ChatMenu({
  editLabel,
  onEdit,
  onClearChat,
  onWatchDemo,
  save,
}: {
  editLabel: string;
  onEdit: () => void;
  onClearChat: () => void;
  onWatchDemo?: () => void;
  /** Signed-in users only: save this conversation to their account. */
  save?: { on: boolean; onChange: (on: boolean) => void };
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const clearDialogRef = useRef<HTMLDialogElement>(null);
  const menuId = useId();
  const clearTitleId = useId();
  const clearDescriptionId = useId();

  const close = useCallback((reason?: "escape" | "outside") => {
    setOpen(false);
    if (reason === "escape") buttonRef.current?.focus();
  }, []);
  useDismiss(open, [buttonRef, menuRef], close);

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  const itemClass =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-sand focus-visible:bg-sand focus-visible:outline-none";

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Chat options"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((o) => !o);
          requestAnimationFrame(() => menuRef.current?.querySelector("button")?.focus());
        }}
        className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-sand hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none"
      >
        <MoreIcon className="size-5" />
      </button>
      {open && (
        <ul
          ref={menuRef}
          id={menuId}
          role="menu"
          onKeyDown={(e) => {
            // Up/Down move between the items.
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const items = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
            const next = (items.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
          }}
          className="animate-fade-in absolute top-full right-0 z-20 mt-1 w-52 rounded-xl border border-line bg-surface p-1 shadow-lift"
        >
          <li role="none">
            <button type="button" role="menuitem" onClick={() => choose(onEdit)} className={itemClass}>
              <PencilIcon className="size-4 text-muted" /> {editLabel}
            </button>
          </li>
          {save && (
            <li role="none">
              <button type="button" role="menuitemcheckbox" aria-checked={save.on} onClick={() => choose(() => save.onChange(!save.on))} className={itemClass}>
                <span aria-hidden className={`grid size-4 place-items-center rounded border text-[10px] ${save.on ? "border-primary bg-primary text-white" : "border-line-strong"}`}>
                  {save.on ? "✓" : ""}
                </span>
                Save conversation
              </button>
            </li>
          )}
          {onWatchDemo && (
            <li role="none">
              <button type="button" role="menuitem" onClick={() => choose(onWatchDemo)} className={itemClass}>
                <PlayIcon className="size-4 text-muted" /> Watch a demo
              </button>
            </li>
          )}
          <li role="none">
            <button type="button" role="menuitem" onClick={() => choose(() => clearDialogRef.current?.showModal())} className={`${itemClass} text-con-deep`}>
              <TrashIcon className="size-4" /> Clear chat
            </button>
          </li>
        </ul>
      )}
      <dialog
        ref={clearDialogRef}
        aria-labelledby={clearTitleId}
        aria-describedby={clearDescriptionId}
        onClose={() => buttonRef.current?.focus()}
        className="m-auto w-[min(25rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-5 text-ink shadow-lift backdrop:bg-ink/45"
      >
        <h2 id={clearTitleId} className="font-display text-xl font-semibold">Clear this chat?</h2>
        <p id={clearDescriptionId} className="mt-2 text-sm text-muted">
          This removes the messages and draft from this room on this device. Your room setup and any saved conversations stay.
        </p>
        <form method="dialog" className="mt-5 flex justify-end gap-2">
          <button autoFocus className="rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:bg-sand">Cancel</button>
          <button onClick={onClearChat} className="rounded-lg bg-con-deep px-3 py-2 text-sm font-semibold text-white hover:bg-ink">Clear chat</button>
        </form>
      </dialog>
    </div>
  );
}
