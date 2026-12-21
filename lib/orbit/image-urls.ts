import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * #146 PR 9a: short-lived signed URLs for the image replies in an Orbit chat, so a created image stays after a reload.
 * Same signing as GET /api/conversations/:id (private "generated" bucket, one hour). Only paths under the signed-in
 * student's own folder are signed; anything else gets no URL. The caller has already checked the chat is theirs.
 */
export async function signedImageUrls(supabase: SupabaseClient, userId: string, rows: readonly { image_path?: string | null }[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const paths = [...new Set(rows.map((r) => r.image_path).filter((p): p is string => typeof p === "string" && p.startsWith(`${userId}/`)))];
  if (!paths.length) return urls;
  const { data } = await supabase.storage.from("generated").createSignedUrls(paths, 60 * 60);
  for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  return urls;
}
