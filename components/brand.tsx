import Image from "next/image";

/** The Orbit wordmark: the mark, then "Orbit AI" with a blue "AI". The mark is decorative, so it has no alt text. */
export function Wordmark({ className = "text-lg", markSize = 24 }: { className?: string; markSize?: number }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight text-ink ${className}`}>
      <Image src="/brand/orbit-mark.png" alt="" width={markSize} height={markSize} className="logo-mono" style={{ width: markSize, height: markSize }} />
      <span>Orbit <span className="text-brand">AI</span></span>
    </span>
  );
}
