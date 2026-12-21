// #146 PR 9a: Create image in Orbit's screen. Pure render and pure helpers, no network.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_THINKING_LEVEL } from "@/config/thinking";
import { IMAGE_MODELS } from "@/config/models";
import { OrbitTools } from "./orbit-tools";
import { claimSend, IMAGE_PRICE_MICROS, IMAGE_TEXT, imageModeAfterEdit, imageOutcome, isImageMessage, orbitImageBody, OrbitImageReply, sendTarget } from "./orbit-image";
import { ORBIT, ORBIT_IMAGES } from "@/config/orbit";
import { addFilesHint, imageErrorText, SearchChip } from "./orbit-chat";

const noop = () => {};
const tools = (extra: Partial<Parameters<typeof OrbitTools>[0]> = {}) => renderToStaticMarkup(createElement(OrbitTools, {
  onAddFiles: noop, addFilesHint: "Up to 3 text documents", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, defaultOpen: true, ...extra,
}));
const reply = (m: Parameters<typeof OrbitImageReply>[0]["m"], last = true) => renderToStaticMarkup(createElement(OrbitImageReply, { m, last, disabled: false, onRetry: noop }));

describe("Tools → Create image", () => {
  it("is a checkbox item in the one Tools menu, off and on, with its own words", () => {
    const off = tools({ image: false, onImage: noop });
    expect(off).toMatch(/role="menuitemcheckbox"[^>]*aria-checked="false"[^>]*>[\s\S]*Create image/);
    expect(off).toContain(IMAGE_TEXT.hintOff);
    const on = tools({ image: true, onImage: noop });
    expect(on).toMatch(/aria-checked="true"/);
    expect(on).toContain(IMAGE_TEXT.hintOn);
    expect(on.match(/role="menu"/g)).toHaveLength(1); // no second menu
  });
  it("isn't offered where the screen doesn't pass it, and is disabled while files are attached", () => {
    expect(tools()).not.toContain("Create image");
    const withFiles = tools({ image: false, onImage: noop, canImage: false });
    expect(withFiles).toMatch(/aria-checked="false"[^>]*disabled=""/);
    expect(withFiles).toContain(IMAGE_TEXT.hintFiles);
  });
  it("the whole menu is disabled while an answer runs (the Tools button is disabled)", () => {
    const busy = renderToStaticMarkup(createElement(OrbitTools, { onAddFiles: noop, addFilesHint: "x", canAddFiles: true, course: null, thinking: DEFAULT_THINKING_LEVEL, onThinking: noop, image: false, onImage: noop, disabled: true }));
    expect(busy).toMatch(/aria-haspopup="menu"[^>]*disabled=""|disabled=""[^>]*aria-haspopup="menu"/);
  });
  it("the image chip has a 44px × with a clear name", () => {
    const html = renderToStaticMarkup(createElement(SearchChip, { label: IMAGE_TEXT.mode, removeLabel: IMAGE_TEXT.removeMode, onRemove: noop }));
    expect(html).toContain("Create image");
    expect(html).toContain(`aria-label="${IMAGE_TEXT.removeMode.replace("'", "&#x27;")}"`);
    expect(html).toContain("h-11 w-11");
  });
  it("says where the description goes", () => expect(IMAGE_TEXT.privacy).toBe("Your description goes to OpenAI."));
});

describe("only an explicit Create image sends to /api/images", () => {
  it("typing \"draw me a cat\" with image mode off goes to /api/orbit", () => {
    expect(sendTarget({ imageMode: false, related: false })).toBe("/api/orbit");
  });
  it("image mode on sends the typed description to /api/images; a tapped Related question never does", () => {
    expect(sendTarget({ imageMode: true, related: false })).toBe("/api/images");
    expect(sendTarget({ imageMode: true, related: true })).toBe("/api/orbit");
  });
  it("the body says orbit and never names a provider (the server decides)", () => {
    expect(orbitImageBody({ prompt: "A synthetic cat", conversationId: null, projectId: "course-1" })).toEqual({ orbit: true, prompt: "A synthetic cat", projectId: "course-1" });
    expect(orbitImageBody({ prompt: "A synthetic cat", conversationId: "chat-1", projectId: "course-1" })).toEqual({ orbit: true, prompt: "A synthetic cat", conversationId: "chat-1" });
  });
  it("a double click sends one request", () => {
    const lock = { current: false };
    expect(claimSend(lock)).toBe(true);
    expect(claimSend(lock)).toBe(false);
  });
});

describe("image mode applies to one message", () => {
  it("cleared once the server accepts the request (it answered with the chat), success or a later failure", () => {
    expect(imageOutcome(200, { conversationId: "c", message: { kind: "image" } })).toEqual({ accepted: true, ok: true, code: undefined });
    expect(imageOutcome(502, { conversationId: "c", error: "timeout" })).toEqual({ accepted: true, ok: false, code: "timeout" });
  });
  it("kept when the send fails before that: offline, signed out, refused before saving", () => {
    expect(imageOutcome(null, null)).toMatchObject({ accepted: false, code: "offline_image" });
    expect(imageOutcome(401, { error: "not_signed_in" })).toMatchObject({ accepted: false, code: "not_signed_in" });
    expect(imageOutcome(402, { error: "budget" })).toMatchObject({ accepted: false, code: "budget" });
    expect(imageOutcome(503, { error: "not_configured" })).toMatchObject({ accepted: false, code: "not_configured" });
  });
  it("replacing the text (a starter, a course launch) clears it; typing and emptying the box to reword keep it", () => {
    expect(imageModeAfterEdit(true, { text: "", replaced: false })).toBe(true);
    expect(imageModeAfterEdit(true, { text: "   ", replaced: false })).toBe(true);
    expect(imageModeAfterEdit(true, { text: "Make me a study plan", replaced: true })).toBe(false);
    expect(imageModeAfterEdit(true, { text: "A synthetic cat", replaced: false })).toBe(true);
    expect(imageModeAfterEdit(false, { text: "draw me a cat", replaced: false })).toBe(false); // never turns it on
  });
});

describe("what the student sees", () => {
  it("creating: a placeholder that says Creating image… as a polite status", () => {
    const html = reply({ kind: "image", content: "A synthetic cat", status: "streaming" });
    expect(html).toContain('role="status"');
    expect(html).toContain(IMAGE_TEXT.creating);
    expect(html).toContain("GPT Image 2.5");
  });
  it("success: the image with the description as its name, at the chat's width, labelled with the model", () => {
    const html = reply({ kind: "image", content: "A synthetic cat", status: "complete", imageUrl: "https://synthetic.invalid/cat.png" });
    expect(html).toContain('alt="A synthetic cat"');
    expect(html).toContain("w-full");
    expect(html).toContain("max-w-full");
    expect(html).toContain(IMAGE_MODELS.openai!.label);
    expect(html).not.toContain("Try again");
  });
  it("demo: the demo note, clearly marked as a demo", () => {
    const html = reply({ kind: "text", content: "(GPT Image 2.5 demo) An image of …", status: "complete" });
    expect(html).toContain("GPT Image 2.5 · demo");
    expect(html).toContain("(GPT Image 2.5 demo)");
  });
  it("failure: a short message and a 44px Try again on the newest reply only; never a spinner", () => {
    const html = reply({ kind: "image", content: "A synthetic cat", status: "error", error: imageErrorText("timeout") });
    expect(html).toContain('role="alert"');
    expect(html).toContain(IMAGE_TEXT.timeout);
    expect(html).toMatch(/min-h-11 min-w-11[^>]*>Try again</);
    expect(html).not.toContain(IMAGE_TEXT.creating);
    expect(reply({ kind: "image", content: "x", status: "error", error: "x" }, false)).not.toContain("Try again");
  });
  it("an image whose link couldn't be made says so", () => {
    expect(reply({ kind: "image", content: "A synthetic cat", status: "complete", imageUrl: null })).toContain(IMAGE_TEXT.missing);
  });
  it("tells image replies from answers (Listen and Copy aren't shown on them)", () => {
    expect(isImageMessage({ role: "assistant", kind: "image" })).toBe(true);
    expect(isImageMessage({ role: "assistant", kind: "text", model_id: "openai-image" })).toBe(true);
    expect(isImageMessage({ role: "assistant", kind: "text", model_id: "xai-default" })).toBe(false);
    expect(isImageMessage({ role: "user", kind: "image" })).toBe(false);
  });
});

describe("Add files in image mode", () => {
  it("the hint says how to add files again while Create image is on", () => {
    expect(addFilesHint({ imageMode: true, count: 0 })).toBe("Turn off Create image to add files");
    expect(addFilesHint({ imageMode: false, count: 0 })).toBe(`Up to ${ORBIT.maxAttachments} files: documents, PDFs (scanned too) or images. You can also paste or drop them`);
    expect(addFilesHint({ imageMode: false, count: ORBIT.maxAttachments })).toContain("the most for one message");
    const html = tools({ image: true, onImage: noop, canAddFiles: false, addFilesHint: addFilesHint({ imageMode: true, count: 0 }) });
    expect(html).toMatch(/role="menuitem"[^>]*disabled=""[\s\S]*Add files[\s\S]*Turn off Create image to add files/);
  });
});

describe("image errors in plain words", () => {
  it("maps each refusal to the existing short text", () => {
    expect(imageErrorText("not_configured")).toBe("Image creation isn't available right now.");
    expect(imageErrorText("provider_disabled")).toBe(IMAGE_TEXT.unavailable);
    expect(imageErrorText("budget")).toBe("You've used your AI allowance for now.");
    expect(imageErrorText("not_signed_in")).toBe("Please sign in again.");
    expect(imageErrorText("save_failed")).toBe("Your description couldn't be saved, so no image was made. Try again.");
    expect(imageErrorText("image_not_saved")).toBe("The image was made but couldn't be saved to this chat.");
    expect(imageErrorText("too_long")).toBe("Keep the description to 4,000 characters or fewer.");
    expect(imageErrorText("offline_image")).toBe(IMAGE_TEXT.offline);
    expect(imageErrorText("image_quiz_chat")).toBe(IMAGE_TEXT.quiz);
    expect(imageErrorText("orbit_busy")).toContain("Another Orbit turn");
    expect(imageErrorText("rate_limited")).toContain("wait a minute");
    expect(imageErrorText("something_new")).toBe(IMAGE_TEXT.failed);
    for (const code of ["not_configured", "budget", "save_failed", "image_not_saved", "too_long", "orbit_busy", "something_new"]) expect(imageErrorText(code)).not.toMatch(/_/);
  });
  it("the save messages say what happened and never send the student to reopen the chat", () => {
    for (const code of ["save_failed", "image_not_saved"]) expect(imageErrorText(code)).not.toMatch(/reopen|may not show|check/i);
    expect(imageErrorText("save_failed")).toMatch(/no image was made/);
    expect(imageErrorText("image_not_saved")).toMatch(/was made/);
    expect(IMAGE_TEXT.tooLong).toContain(ORBIT_IMAGES.maxPrompt.toLocaleString("en-US"));
  });
  it("a reply shown with the Try again button says 'Try again' once (the button), not in its sentence too", () => {
    const strip = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    for (const code of ["provider_error", "timeout", "image_not_saved"]) {
      const html = reply({ kind: "image", content: "a lighthouse at dusk", status: "error", error: imageErrorText(code) });
      expect(html).toContain("Try again</button>");
      expect(strip(html).match(/try again/gi)).toHaveLength(1);
    }
  });
  it("the low-allowance line uses the flat price from config", () => {
    expect(IMAGE_PRICE_MICROS).toBe(Math.ceil(IMAGE_MODELS.openai!.pricePerImage! * 1_000_000));
  });
});
