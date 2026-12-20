import { describe, expect, it } from "vitest";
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

  // #145 TOOLS-7: a damaged or fake .zip shows the zip library's own error, with its documentation link,
  // instead of a sentence a student can act on.
  it.fails("explains a damaged .zip in plain words", async () => {
    await expect(readExportFile(file("PK not really a zip", "export.zip", "application/zip"))).rejects.toThrow(/Couldn't read that file|isn't a ChatGPT or Claude export|No conversations\.json/);
  });
});
