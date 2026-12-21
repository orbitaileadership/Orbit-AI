/**
 * #146 PR 9a: a created image in later Orbit answers. An image reply is saved with the student's description as its
 * content, so sending that row as it is would show the AIs an "assistant answer" they never wrote, and leaving it out
 * would silently drop a turn. Orbit sends this short neutral marker in its place instead (plain, adaptive and tool
 * paths). It holds no prompt text: the student's description is the user message just before it.
 */
export const IMAGE_MARKER = "[Orbit created an image from the student's description above, with an image model. This is not an answer you wrote, and you can't see the image.]";

/** True for a saved Orbit image reply: kind "image", or the demo note an image request saves (model "<provider>-image"). */
export function isImageReply(row: { role: string; kind?: string | null; model_id?: string | null }): boolean {
  return row.role === "assistant" && (row.kind === "image" || Boolean(row.model_id?.endsWith("-image")));
}

/** The row as later Orbit answers see it: an image reply becomes the neutral marker, every other row is unchanged. */
export function withImageMarker<T extends { role: string; kind?: string | null; model_id?: string | null; content: string }>(row: T): T {
  return isImageReply(row) ? { ...row, content: IMAGE_MARKER } : row;
}
