import { MAX_FILE_BYTES } from "@/config/files";
import { readFile } from "@/lib/read-file";

export async function POST(request: Request) {
  // Until login exists, this works only with `npm run dev` on your own computer.
  if (process.env.NODE_ENV !== "development") {
    return Response.json({ error: "Not available yet." }, { status: 404 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose a file first." }, { status: 400 });
  }
  if (!/\.(pdf|txt)$/i.test(file.name)) {
    return Response.json({ error: "Orbit can only read PDF and text files for now." }, { status: 415 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json({ error: "That file is too big. The limit is 20 MB." }, { status: 413 });
  }

  try {
    const pages = await readFile(file);
    if (!pages.some((page) => page.text.trim())) {
      return Response.json({ error: "Orbit found no text in that file. It may be a scan or empty." }, { status: 422 });
    }
    return Response.json({ pages });
  } catch {
    return Response.json({ error: "Orbit couldn't read that file. It may be damaged or locked." }, { status: 422 });
  }
}
