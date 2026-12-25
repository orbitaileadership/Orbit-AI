"use client";

import Link from "next/link";
import { useState } from "react";
import { SaveBox } from "@/app/save-box";
import { chunkPages, type Chunk } from "@/lib/chunk";
import { PdfReaderError, readFile } from "@/lib/read-file";

export default function Home() {
  const [message, setMessage] = useState("No file chosen yet.");
  const [fileName, setFileName] = useState("");
  const [course, setCourse] = useState(""); // kept here so it stays when the file changes
  const [password, setPassword] = useState("");
  const [chunks, setChunks] = useState<Chunk[]>([]);
  const [busy, setBusy] = useState(false);

  async function read(file: File | undefined) {
    if (!file || busy) return;
    setChunks([]);
    if (!/\.(pdf|txt)$/i.test(file.name)) {
      setMessage("Orbit can only read PDF and text files for now.");
      return;
    }

    setBusy(true);
    setMessage(`Reading ${file.name}…`);
    try {
      const found = chunkPages(await readFile(file));
      if (found.length > 0) {
        setFileName(file.name);
        setChunks(found);
        setMessage(`${file.name}: ${found.length} ${found.length === 1 ? "piece" : "pieces"}`);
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

      <Link href="/search" className="text-brand underline">
        Search a course
      </Link>

      <p className="max-w-full break-words text-ink-muted" aria-live="polite">
        {message}
      </p>

      {chunks.length > 0 && (
        <SaveBox
          fileName={fileName}
          chunks={chunks}
          course={course}
          setCourse={setCourse}
          password={password}
          setPassword={setPassword}
        />
      )}

      {chunks.map(({ chunkIndex, page, content }) => (
        <section key={chunkIndex} className="w-full max-w-2xl rounded-lg bg-surface-100 p-4 text-left">
          <h2 className="font-medium">
            Piece {chunkIndex + 1}
            {page && ` · Page ${page}`}
          </h2>
          <p className="whitespace-pre-wrap break-words text-ink-muted">{content}</p>
        </section>
      ))}
    </main>
  );
}
