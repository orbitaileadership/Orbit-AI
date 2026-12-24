"use client";

import { useState } from "react";

export default function Home() {
  const [file, setFile] = useState<File | null>(null);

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
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>

      <p className="max-w-full break-words text-ink-muted" aria-live="polite">
        {file ? `You chose: ${file.name}` : "No file chosen yet."}
      </p>
    </main>
  );
}
