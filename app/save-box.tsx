"use client";

import { useState } from "react";
import type { Chunk } from "@/lib/chunk";

type Props = {
  fileName: string;
  chunks: Chunk[];
  course: string;
  setCourse: (course: string) => void;
  password: string;
  setPassword: (password: string) => void;
};

const inputStyle = "rounded-lg border border-ink-subtle bg-surface-100 px-4 py-3 font-normal";

/** Asks which course a file belongs to, then sends its pieces to be saved. */
export function SaveBox({ fileName, chunks, course, setCourse, password, setPassword }: Props) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("Saving…");
    try {
      const response = await fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course, fileName, chunks, password }),
      });
      const result = await response.json();
      const pieces = result.saved === 1 ? "piece" : "pieces";
      setMessage(response.ok ? `Saved ${result.saved} ${pieces} to ${result.course}.` : result.error);
    } catch {
      setMessage("Orbit couldn't tell if that saved. Check your connection and the course before trying again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="flex w-full max-w-md flex-col gap-3 text-left">
      {/* `npm run dev` on your own computer doesn't need the password. Keep this box above Course:
          browsers can treat the box just before a password as a username, and fill it in later. */}
      {process.env.NODE_ENV !== "development" && (
        <label className="flex flex-col gap-1 font-medium">
          Team password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            className={inputStyle}
          />
        </label>
      )}
      <label className="flex flex-col gap-1 font-medium">
        Course
        <input
          value={course}
          onChange={(event) => setCourse(event.target.value)}
          placeholder="COMPSCI 1020"
          required
          className={inputStyle}
        />
      </label>
      {/* "disabled" would drop keyboard focus, so save() ignores clicks while busy. */}
      <button aria-disabled={busy} className="cursor-pointer rounded-lg bg-brand px-6 py-3 font-medium text-on-brand">
        Save to course
      </button>
      <p className="break-words text-ink-muted" aria-live="polite">{message}</p>
    </form>
  );
}
