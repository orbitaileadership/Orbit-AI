// Plain words for failed file actions (FILES-4, FILES-10). Never shows "Failed to fetch" or an error code.

export const REMOVE_OFFLINE = "Couldn't remove the file. Check your connection and try again.";
export const REMOVE_FAILED = "Couldn't remove the file. Try again.";
export const PREVIEW_OFFLINE = "Couldn't open this file. Check your connection.";
export const PREVIEW_FAILED = "Couldn't open this file. Try again.";
export const PREVIEW_GONE = "This file is no longer available.";
export const DOWNLOAD_OFFLINE = "Couldn't download this file. Check your connection and try again.";
export const DOWNLOAD_FAILED = "Could not download this file.";

/** Removes one of the student's files. Returns null when it's gone, or what to tell the student. */
export async function removeFile(id: string): Promise<string | null> {
  const res = await fetch(`/api/files/${id}`, { method: "DELETE" }).catch(() => null);
  if (!res) return REMOVE_OFFLINE;
  if (res.ok) return null;
  // A course source (409 course_source) comes with the server's own explanation.
  const body = (await res.json().catch(() => ({}))) as { message?: unknown };
  return typeof body.message === "string" && body.message.trim() ? body.message : REMOVE_FAILED;
}

/** status null = the request never reached Orbit (offline or blocked). */
export function previewProblem(status: number | null): { message: string; retry: boolean } {
  if (status === null) return { message: PREVIEW_OFFLINE, retry: true };
  if (status === 404) return { message: PREVIEW_GONE, retry: false };
  return { message: PREVIEW_FAILED, retry: true };
}

export function downloadProblem(status: number | null): string {
  return status === null ? DOWNLOAD_OFFLINE : status === 404 ? PREVIEW_GONE : DOWNLOAD_FAILED;
}

/**
 * Where a folder's error goes when it arrives (FILES-12): into that folder's dialog if it is the one open,
 * otherwise the page notice, named by folder. Never into another folder's dialog.
 */
export function folderErrorTarget(openFolderId: string | null | undefined, folderId: string): "dialog" | "notice" {
  return openFolderId === folderId ? "dialog" : "notice";
}
export const folderNotice = (folderName: string, text: string) => `${folderName}: ${text}`;
