"use client";

import { useState } from "react";

type Piece = { source_file: string; page: number | null; content: string; score: number };

const inputStyle = "rounded-lg border border-ink-subtle bg-surface-100 px-4 py-3 font-normal";

/** Type a question and see the pieces of the course that match it best. */
export default function Search() {
  const [message, setMessage] = useState("");
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [busy, setBusy] = useState(false);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const typed = Object.fromEntries(new FormData(event.currentTarget)); // password, course and question
    setBusy(true);
    setPieces([]);
    setMessage("Searching…");
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(typed),
      });
      const result = await response.json();
      if (!response.ok)
        setMessage(typeof result.error === "string" ? result.error : "Orbit couldn't search. Try again.");
      else if (result.pieces.length === 0) setMessage(`Nothing is saved for ${result.course} yet.`);
      else {
        setPieces(result.pieces);
        setMessage(`Closest pieces in ${result.course}, best first:`);
      }
    } catch {
      setMessage("Orbit couldn't search. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <main className="flex flex-1 flex-col items-center gap-6 p-6">
      <h1 className="text-4xl font-semibold tracking-tight">Search a course</h1>

      {/* "post" keeps the password out of the address if someone searches before the page's code has loaded. */}
      <form method="post" onSubmit={search} className="flex w-full max-w-md flex-col gap-3">
        {/* `npm run dev` on your own computer doesn't need the password. */}
        {process.env.NODE_ENV !== "development" && (
          <label className="flex flex-col gap-1 font-medium">
            Team password
            <input name="password" type="password" autoComplete="current-password" required className={inputStyle} />
          </label>
        )}
        <label className="flex flex-col gap-1 font-medium">
          Course
          <input name="course" placeholder="BUSINESS 3300" required className={inputStyle} />
        </label>
        <label className="flex flex-col gap-1 font-medium">
          Question
          <input name="question" placeholder="When is the midterm?" required className={inputStyle} />
        </label>
        {/* "disabled" would drop keyboard focus, so search() ignores clicks while busy. */}
        <button aria-disabled={busy} className="cursor-pointer rounded-lg bg-brand px-6 py-3 font-medium text-on-brand">
          Search
        </button>
        <p className="break-words text-ink-muted" aria-live="polite">{message}</p>
      </form>

      {pieces.map(({ source_file, page, content, score }, i) => (
        <section key={i} className="w-full max-w-2xl rounded-lg bg-surface-100 p-4">
          <h2 className="break-words font-medium">
            {source_file}
            {page && ` · Page ${page}`} · Match {score.toFixed(2)}
          </h2>
          <p className="whitespace-pre-wrap break-words text-ink-muted">{content}</p>
        </section>
      ))}
    </main>
  );
}
