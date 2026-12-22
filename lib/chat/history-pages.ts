import type { SupabaseClient } from "@supabase/supabase-js";
import { HISTORY_PAGE_ROWS } from "@/config/context";

type ReadError = { code?: string; message?: string };
export type AllMessages<T> = { data: T[]; error: null } | { data: null; error: ReadError };

/**
 * Every saved message of one student's chat, oldest first. The database returns at most 1,000 rows per request
 * (supabase/config.toml max_rows), so a plain `order("seq")` read silently stops at the oldest 1,000. This reads page by
 * page after the last seq seen and stops only on an empty page: a short page does not prove the end, because the real
 * cap can be lower than the page size. A failed page fails the whole read (never a partial list). `columns` must
 * include `seq`. `userId` adds an owner filter on top of RLS ("own messages": user_id = auth.uid()); null leaves the
 * owner check to RLS and the caller's own conversation check, as the four chats' turn read did before paging.
 */
export async function readAllMessages<T extends { seq: number }>(
  supabase: SupabaseClient,
  conversationId: string,
  userId: string | null,
  columns: string,
  pageRows: number = HISTORY_PAGE_ROWS,
): Promise<AllMessages<T>> {
  const size = Math.max(1, Math.min(pageRows, HISTORY_PAGE_ROWS));
  const all: T[] = [];
  let last: number | null = null;
  for (;;) {
    let query = supabase.from("messages").select(columns).eq("conversation_id", conversationId);
    if (userId !== null) query = query.eq("user_id", userId);
    if (last !== null) query = query.gt("seq", last);
    const { data, error } = await query.order("seq", { ascending: true }).limit(size);
    if (error) return { data: null, error };
    // Only rows after the last one seen count, so a page that repeats rows can't loop or duplicate.
    const page = ((data ?? []) as unknown as T[]).filter((r) => last === null || r.seq > last);
    if (!page.length) return { data: all, error: null };
    all.push(...page);
    last = page.reduce((max, r) => (r.seq > max ? r.seq : max), page[0].seq);
  }
}
