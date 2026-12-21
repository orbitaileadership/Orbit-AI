import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { readExportFile } from "./history";

// #145 student audit (tools area): Settings → Import AI data with the wrong file. Synthetic files only.
// https://github.com/orbitaileadership/Orbit-AI/issues/145

const file = (body: BlobPart, name: string, type: string) => new File([body], name, { type });

describe("readExportFile with the wrong file", () => {
  it("explains a file that isn't JSON", async () => {
    await expect(readExportFile(file("{not json", "conversations.json", "application/json"))).rejects.toThrow(/Couldn't read that file/);
  });

  it("explains an image picked by mistake", async () => {
    await expect(readExportFile(file(new Uint8Array([137, 80, 78, 71, 0, 1]), "photo.png", "image/png"))).rejects.toThrow(/Couldn't read that file/);
  });

  it("explains an export with no conversations", async () => {
    await expect(readExportFile(file("[]", "conversations.json", "application/json"))).rejects.toThrow("That export has no conversations.");
  });

  // #145 TOOLS-7 (fixed in PR 5c): a damaged or fake .zip used to show the zip library's own error and link.
  it("explains a damaged .zip in plain words", async () => {
    const error = await readExportFile(file("PK not really a zip", "export.zip", "application/zip")).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Couldn't read that .zip. Choose the export file from ChatGPT or Claude again.");
  });

  it("explains a zip whose conversations.json can't be read", async () => {
    // A real zip whose only entry claims deflate but holds garbage bytes, so reading the entry fails.
    const zip = new JSZip();
    zip.file("conversations.json", "[]", { compression: "DEFLATE" });
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    const nameAt = indexOf(bytes, new TextEncoder().encode("conversations.json"));
    // Local header: 30 bytes then the name; corrupt the compressed data right after it.
    const dataAt = nameAt + "conversations.json".length;
    for (let i = dataAt; i < dataAt + 4; i++) bytes[i] = 0xff;
    const error = await readExportFile(file(bytes as BlobPart, "export.zip", "application/zip")).catch((e: Error) => e);
    expect((error as Error).message).toBe("Couldn't read that .zip. Choose the export file from ChatGPT or Claude again.");
    expect((error as Error).message).not.toMatch(/https?:|central directory/i);
  });

  it("still says which file is missing from a valid zip, and still parses a real export", async () => {
    const empty = new JSZip();
    empty.file("chat.html", "<p>synthetic</p>");
    await expect(readExportFile(file((await empty.generateAsync({ type: "uint8array" })) as BlobPart, "export.zip", "application/zip"))).rejects.toThrow(/^No conversations\.json in that \.zip/);
    const good = new JSZip();
    const claude = [{ uuid: "synthetic-1", name: "Synthetic chat", updated_at: "2026-01-01T00:00:00Z", chat_messages: [{ sender: "human", text: "Synthetic question" }, { sender: "assistant", text: "Synthetic answer" }] }];
    good.file("data/conversations.json", JSON.stringify(claude));
    const parsed = await readExportFile(file((await good.generateAsync({ type: "uint8array" })) as BlobPart, "export.zip", "application/zip"));
    expect(parsed.source).toBe("claude");
    expect(parsed.chats).toHaveLength(1);
  });
});

function indexOf(haystack: Uint8Array, needle: Uint8Array) {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}
