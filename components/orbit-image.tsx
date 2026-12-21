"use client";

import { IMAGE_MODELS } from "@/config/models";
import { ORBIT_IMAGES } from "@/config/orbit";
import { ImagePending } from "@/components/pending-indicator";

// #146 PR 9a: Create image in Orbit. What the student reads (docs/ORBIT_TOOLS_PLAN.md sections 5 and 10).
const model = IMAGE_MODELS[ORBIT_IMAGES.provider];
export const IMAGE_TEXT = {
  mode: "Create image",
  placeholder: "Describe an image",
  privacy: "Your description goes to OpenAI.",
  hintOff: "Describe it and OpenAI makes it",
  hintOn: "On: your next message makes an image",
  hintFiles: "Remove the attached files first",
  removeMode: "Don't create an image",
  creating: "Creating image…",
  unavailable: "Image creation isn't available right now.",
  failed: "The image couldn't be created.", // the Try again button follows it, so the sentence doesn't say it too
  timeout: "This took too long and stopped.",
  offline: "Couldn't reach Orbit, so the image may not have been made. Check your connection and try again.",
  // save_failed: the description wasn't saved, the reservation was released and no image was made.
  saveFailed: "Your description couldn't be saved, so no image was made. Try again.",
  // image_not_saved: the image was made (and charged) but neither it nor its reply row was saved, so a reload won't show it.
  notSaved: "The image was made but couldn't be saved to this chat.",
  tooLong: `Keep the description to ${ORBIT_IMAGES.maxPrompt.toLocaleString("en-US")} characters or fewer.`,
  noFiles: "Turn off Create image to add files",
  quiz: "Create image isn't available in a quiz chat. Start a new chat to make an image.",
  empty: "Describe the image first.",
  noRoom: "Not enough allowance left for an image.",
  missing: "Image unavailable.",
  label: model?.label ?? "Image model",
} as const;
/** The flat price of one Orbit image, in micro-dollars, from config/models.ts (for the low-allowance line only). */
export const IMAGE_PRICE_MICROS = model?.pricePerImage != null ? Math.ceil(model.pricePerImage * 1_000_000) : 0;

/** The POST /api/images body for Orbit. No provider: the server always uses ORBIT_IMAGES. */
export function orbitImageBody(i: { prompt: string; conversationId: string | null; projectId?: string }) {
  return { orbit: true, prompt: i.prompt, ...(i.conversationId ? { conversationId: i.conversationId } : i.projectId ? { projectId: i.projectId } : {}) };
}

/**
 * Pure: how a Create image request ended. The server accepted it once it answers with the chat's id (the description
 * is saved); then image mode clears, like an accepted one-message search. Anything before that (offline, signed out,
 * refused before saving) isn't accepted, so the description goes back in the box and image mode stays on.
 */
export function imageOutcome(status: number | null, out: { conversationId?: unknown; error?: unknown; message?: unknown } | null) {
  const accepted = status !== null && status !== 401 && typeof out?.conversationId === "string";
  const ok = accepted && status! >= 200 && status! < 300 && Boolean(out?.message) && !out?.error;
  const code = status === null ? "offline_image" : status === 401 ? "not_signed_in" : ok ? undefined : typeof out?.error === "string" ? out.error : "unknown";
  return { accepted, ok, code };
}

/** Pure: where a send goes. Only image mode, turned on in Tools, sends the typed text to /api/images; no typed words do. */
export const sendTarget = (i: { imageMode: boolean; related: boolean }): "/api/images" | "/api/orbit" => i.imageMode && !i.related ? "/api/images" : "/api/orbit";

/** Takes the send lock, or says no if a send is already running: a double click sends one request. */
export function claimSend(lock: { current: boolean }): boolean {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

/**
 * Pure: image mode after the box's text changes. Replacing the text (a starter, a course launch) clears it; typing,
 * and emptying the box to reword the description, keep it (the chip, placeholder and Send label still show it's on).
 */
export const imageModeAfterEdit = (on: boolean, edit: { text: string; replaced: boolean }) => on && !edit.replaced;

/** True for an Orbit image reply, saved (kind "image") or the demo note an image request saves. */
export const isImageMessage = (m: { role: string; kind?: string; model_id?: string }) => m.role === "assistant" && (m.kind === "image" || Boolean(m.model_id?.endsWith("-image")));

/** The image reply in the transcript: creating, the image, the demo note, or a short error with Try again (44px). */
export function OrbitImageReply({ m, last, disabled, onRetry }: {
  m: { kind?: string; content: string; status?: string; imageUrl?: string | null; error?: string };
  last: boolean; disabled: boolean; onRetry: () => void;
}) {
  const demo = m.kind !== "image" && m.status !== "streaming" && m.status !== "error";
  return <>
    <p className="mb-1.5 text-xs font-medium text-ink-muted">{IMAGE_TEXT.label}{demo ? " · demo" : ""}</p>
    {m.status === "streaming"
      ? <ImagePending label={IMAGE_TEXT.creating} />
      : m.status === "error"
      ? <p role="alert" className="text-[16px] leading-7 text-ink">{m.error ?? IMAGE_TEXT.failed}{last && <>{" "}<button type="button" disabled={disabled} onClick={onRetry}
          className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 font-medium text-brand underline underline-offset-4 disabled:opacity-40">Try again</button></>}</p>
      : demo
      ? <p className="text-[16px] leading-7 text-ink-muted">{m.content}</p>
      : m.imageUrl
      ? <a href={m.imageUrl} target="_blank" rel="noreferrer" className="block w-full max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.imageUrl} alt={m.content} className="h-auto w-full max-w-full rounded-2xl border border-line" />
        </a>
      : <p className="text-sm text-ink-muted">{IMAGE_TEXT.missing}</p>}
  </>;
}

export function ImageIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
      <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="6" cy="6.6" r="1.2" fill="currentColor" />
      <path d="M2.6 11.6l3.4-3.2 2.6 2.4 1.8-1.6 3 2.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}
