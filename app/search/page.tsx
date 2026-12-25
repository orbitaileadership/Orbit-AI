"use client";

import { useEffect, useRef, useState } from "react";
import { ANSWER } from "@/config/ai";
import type { Piece } from "@/lib/answer";
import { readAnswer } from "@/lib/read-answer";

type Line = { course?: string; pieces?: Piece[]; text?: string; done?: boolean };

const inputStyle = "rounded-lg border border-ink-subtle bg-surface-100 px-4 py-3 font-normal";

/** Type a question and see an AI's answer, with the pieces of the course it was written from. */
export default function Search() {
  const [message, setMessage] = useState("");
  const [answer, setAnswer] = useState("");
  const [incomplete, setIncomplete] = useState(false);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController>(null);

  // Leaving the page stops the request, so OpenAI doesn't keep writing an answer nobody will see.
  useEffect(() => () => request.current?.abort(), []);

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const typed = Object.fromEntries(new FormData(event.currentTarget)); // password, course and question
    setBusy(true);
    setPieces([]);
    setAnswer("");
    setIncomplete(false);
    setMessage("Searching…");
    request.current = new AbortController();
    let started = false;
    let wrote = false;
    let finished = false;
    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(typed),
        // Gives up on a dead connection after 150 seconds. The server can take 130: 60 + 10 to search, 60 to answer.
        signal: AbortSignal.any([request.current.signal, AbortSignal.timeout(150_000)]),
      });
      if (!response.ok || !response.body) {
        const { error } = await response.json();
        setMessage(typeof error === "string" ? error : "Orbit couldn't search. Try again.");
        return setBusy(false);
      }
      for await (const json of readAnswer(response.body)) {
        const line: Line = JSON.parse(json);
        if (line.pieces) {
          if (line.pieces.length === 0) {
            setMessage(`Nothing is saved for ${line.course} yet.`);
            return setBusy(false);
          }
          started = true;
          setPieces(line.pieces);
          setMessage("Writing the answer…");
        }
        if (line.text) {
          wrote = true;
          setAnswer((soFar) => soFar + line.text);
        }
        if (line.done) finished = true;
      }
    } catch {
      // A lost connection. The message below says how far it got.
    }
    if (finished) setMessage(`Answered by ${ANSWER.name}. It can make mistakes, so check the pieces below.`);
    else if (wrote) {
      setIncomplete(true);
      setMessage("Orbit couldn't finish the answer, so it's incomplete. Try again, or ask for something shorter.");
    } else if (started) setMessage("Orbit couldn't write an answer. Try again.");
    else setMessage("Orbit couldn't search. Check your connection and try again.");
    setBusy(false);
  }

  return (
    <main className="flex flex-1 flex-col items-center gap-6 p-6">
      <h1 className="text-4xl font-semibold tracking-tight">Ask a course</h1>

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
          {busy ? "Asking…" : "Ask"}
        </button>
        <p className="break-words text-ink-muted" aria-live="polite">{message}</p>
      </form>

      {/* Not aria-live, or a screen reader could start over at every new word. The message above says when it's done. */}
      {answer && <p className="w-full max-w-2xl whitespace-pre-wrap break-words">{answer}</p>}
      {/* A long answer can push the message above off the screen, so this marks where the answer stopped. */}
      {incomplete && <p className="w-full max-w-2xl font-medium text-warning">Incomplete: the answer stopped here.</p>}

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
