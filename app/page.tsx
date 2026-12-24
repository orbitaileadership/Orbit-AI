"use client";

import { useState } from "react";
import { PdfReaderError, readFile, type Page } from "@/lib/read-file";

export default function Home() {
  const [message, setMessage] = useState("No file chosen yet.");
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);

  async function read(file: File | undefined) {
    if (!file || busy) return;
    setPages([]);
    if (!/\.(pdf|txt)$/i.test(file.name)) {
      setMessage("Orbit can only read PDF and text files for now.");
      return;
    }

    setBusy(true);
    setMessage(`Reading ${file.name}…`);
    try {
      const found = await readFile(file);
      if (found.some((page) => page.text.trim())) {
        setPages(found);
        setMessage(`Text from ${file.name}`);
      } else {
        setMessage("Orbit found no text in that file. It may be a scan or empty.");
      }
    } catch (error) {
      setMessage(
        error instanceof PdfReaderError
          ? "Orbit couldn't load its PDF reader. Check your connection or update your browser, then refresh the page."
          : "Orbit couldn't read that file. It may be damaged or locked.",
      );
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
            read(event.target.files?.[0]);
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
