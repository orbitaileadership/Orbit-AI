import { Wordmark } from "@/components/brand";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1>
        <Wordmark className="text-4xl" markSize={48} />
      </h1>
      <p className="text-ink-muted">A new Orbit is on the way.</p>
    </main>
  );
}
