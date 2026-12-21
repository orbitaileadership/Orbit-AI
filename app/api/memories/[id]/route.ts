import { isUuid, json, requireAppUser } from "@/lib/api";

// DELETE /api/memories/:id → forget one of the student's own memories (filtered by user, RLS as backstop).
export async function DELETE(_: Request, ctx: RouteContext<"/api/memories/[id]">) {
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "not_found" }, 404);
  const { data, error } = await auth.supabase.from("memories").delete().eq("id", id).eq("user_id", auth.user.id).select("id").maybeSingle();
  if (error) return json({ error: "delete_failed" }, 500);
  // Another student's id, or one already deleted: nothing was removed.
  if (!data) return json({ error: "not_found" }, 404);
  return json({ ok: true, id: data.id });
}
