// #146 PR 8b fix round 3 (tester R3-1): on a short phone screen the write card is taller than the space above the
// message box, so its heading and To line can be off the top while Send shows. Send now names the recipient.
// Static markup only (vitest has no DOM). Synthetic addresses only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emailConfirmText, FolderActivity, type Activity } from "./folder-activity";

const noop = () => {};
const card = (name: string, to: string, detail?: string) => renderToStaticMarkup(createElement(FolderActivity, {
  items: [{ id: "e1", name, label: "Send an email", status: "waiting", ...(detail ? { detail } : {}), email: { to, cc: "", subject: "Extension", body: "Synthetic body.\n".repeat(30) } } as Activity],
  onDecide: noop,
}));
const sendButton = (html: string) => /<button[^>]*class="min-h-11 [^"]*bg-brand[^"]*"[^>]*>([^<]*)<\/button>/.exec(html);

describe("R3-1: Send names who the email goes to", () => {
  it("the confirm text: the recipient on Send, Save draft unchanged, plain Send with no recipient", () => {
    expect(emailConfirmText("prof@example.test", false)).toBe("Send to prof@example.test");
    expect(emailConfirmText("  prof@example.test ", false)).toBe("Send to prof@example.test");
    expect(emailConfirmText("a@example.test, b@example.test", false)).toBe("Send to a@example.test, b@example.test");
    expect(emailConfirmText("", false)).toBe("Send");
    expect(emailConfirmText("prof@example.test", true)).toBe("Save draft");
  });
  it("a long card's Send button shows the recipient, stays 44px, and wraps a long address instead of overflowing", () => {
    const html = card("gmail_send", "a.very.long.synthetic.professor.address@department.example.test");
    const send = sendButton(html);
    expect(send?.[1]).toBe("Send to a.very.long.synthetic.professor.address@department.example.test");
    expect(send?.[0]).toContain("wrap-anywhere");
    expect(send?.[0]).toContain("max-w-full");
    expect(send?.[0]).toContain("rounded-3xl"); // a pill on one line, a rounded box when a long address wraps
    expect(html).toMatch(/<button[^>]*class="min-h-11 [^"]*"[^>]*>Don&#x27;t send<\/button>/);
  });
  it("a reply with no address yet says Send; a draft says Save draft", () => {
    expect(sendButton(card("gmail_send", "", "reply"))?.[1]).toBe("Send");
    expect(sendButton(card("gmail_create_draft", "prof@example.test"))?.[1]).toBe("Save draft");
  });
});
