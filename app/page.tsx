"use client";

import { useState } from "react";
import type { Page } from "@/lib/read-file";

export default function Home() {
  const [message, setMessage] = useState("No file chosen yet.");
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);

  async function upload(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true);
    setPages([]);
    setMessage(`Reading ${file.name}…`);

    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/upload", { method: "POST", body: form });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        // The reply isn't from our route: the live site's host can refuse a big file itself.
        setMessage("Not available yet.");
      } else {
        const result = await response.json();
        if (response.ok) setPages(result.pages);
        setMessage(response.ok ? `Text from ${file.name}` : result.error);
      }
    } catch {
      setMessage("Something went wrong. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">
        Orbit <span className="text-brand">AI</span>
      </h1>

      <label className="cursor-pointer rounded-lg bg-brand px-6 py-3 font-medium text-on-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
        Choose a file
        <input
          type="file"
          accept=".pdf,.txt"
          // Stops the browser refilling the file after Back, when our text has reset.
          autoComplete="off"
          className="sr-only"
          // While reading, block the file picker. "disabled" would drop keyboard focus.
          aria-disabled={busy}
          onClick={(event) => {
            if (busy) event.preventDefault();
          }}
          onChange={(event) => {
            upload(event.target.files?.[0]);
            event.target.value = ""; // lets you pick the same file again
          }}
        />
      </label>

      <p className="max-w-full break-words text-ink-muted" aria-live="polite">
        {message}
      </p>

      {pages.map(({ page, text }) => (
        <section key={page ?? 0} className="w-full max-w-2xl rounded-lg bg-surface-100 p-4 text-left">
          {page && <h2 className="font-medium">Page {page}</h2>}
          <p className="whitespace-pre-wrap break-words text-ink-muted">{text.trim() ? text : "No text on this page."}</p>
        </section>
      ))}
    </main>
  );
}
