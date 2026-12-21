"use client";

import { useId } from "react";

// One uploaded file: name, type, and whether we could read it.
export function FileChip({ name, kind, state, detail, onOpen, onRemove, wide, touch }: {
  name: string;
  kind?: "document" | "image" | string;
  state: "uploading" | "ready" | "failed" | "needs_ocr" | string;
  detail?: string;
  onOpen?: () => void;
  onRemove?: () => void;
  wide?: boolean;
  touch?: boolean; // #146 PR 7a (Orbit): a 44px remove button with a visible focus ring; the four chats keep the small one
}) {
  const bad = state === "failed"; // Scans have their own limited-text status; they are not extraction failures.
  const ext = name.split(".").pop()?.toUpperCase().slice(0, 4) ?? "";
  const statusId = useId();
  const statusText = detail ?? (state === "uploading" ? "Uploading…"
    : state === "queued" || state === "processing" ? "Indexing…"
    : state === "needs_ocr" ? "Scanned · limited text"
    : state === "failed" ? "Couldn't read this file"
    : kind === "image" ? "Image" : "Ready");
  // A refusal reason wraps so it can be read on a phone, where there is no hover title (FILES-9).
  const reasonClass = bad ? "whitespace-normal break-words text-danger" : "truncate text-ink-subtle";
  return (
    <div title={detail ?? name}
      className={`relative flex min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-left ${bad ? "border-danger/40 bg-danger-surface" : "border-line bg-surface-200"} ${wide ? "w-full" : bad ? "max-w-full sm:max-w-96" : "max-w-64"}`}>
      <span className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-xs font-bold ${kind === "image" ? "bg-surface-300 text-ink-muted" : "bg-brand text-on-brand"}`}>
        {state === "uploading" ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : kind === "image" ? "IMG" : ext}
      </span>
      {onOpen ? <button type="button" onClick={onOpen} aria-label={`Preview ${name}`} aria-describedby={statusId} className="min-w-0 flex-1 text-left hover:underline">
        <span className="block truncate text-xs font-medium text-ink">{name}</span>
        <span aria-hidden="true" className={`block text-xs ${reasonClass}`}>
          {statusText}
        </span>
      </button> : <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium text-ink">{name}</span>
        <span aria-hidden="true" className={`block text-xs ${reasonClass}`}>{statusText}</span>
      </span>}
      <span id={statusId} role="status" aria-live="polite" aria-atomic="true" className="sr-only">{name}: {statusText}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} {...(touch ? { "data-orbit-file-remove": "" } : {})}
          className={`grid ${touch ? "-my-1.5 -mr-2 h-11 w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand" : "h-6 w-6"} shrink-0 place-items-center rounded-full text-ink-subtle hover:bg-surface-300 hover:text-ink`}>
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>
  );
}
