import { isProvider } from "@/config/models";
import { dbError, json, requireAppUser } from "@/lib/api";

// GET /api/conversations?provider=anthropic → this app's chats, newest first.
// #146 PR 10: provider=older → every chat that isn't Orbit's (the four separate AIs, old Wolfram and quiz chats), and
// provider=all → every chat; both say which app each chat belongs to ("orbit" or the provider), so Orbit can list and
// open old chats as read-only history. Same owner filter, archived flag and paging as the per-app lists.
export async function GET(request: Request) {
  const auth = await requireAppUser();
  if ("error" in auth) return auth.error;
  const params = new URL(request.url).searchParams;
  const provider = params.get("provider");
  const archived = params.get("archived") === "true";
  const offset = Number(params.get("offset") ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) return json({ error: "bad_request" }, 400);
  const scope = provider === "older" || provider === "all" ? provider : null;
  if (!isProvider(provider) && provider !== "orbit" && !scope) return json({ error: "bad_request" }, 400);

  let query = auth.supabase
    .from("conversations")
    .select(`id, title, model_id, project_id, section_folder_id, updated_at${scope ? ", provider, orbit_mode" : ""}`);
  if (scope === "older") query = query.eq("orbit_mode", false);
  else if (!scope) query = query.eq("provider", provider === "orbit" ? "openai" : provider).eq("orbit_mode", provider === "orbit");
  const { data, error } = await query
    .eq("user_id", auth.user.id)
    .eq("archived", archived)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + 199);
  if (error) return dbError(error, "load_failed");
  const rows = (data ?? []) as unknown as { id: string; title: string; model_id: string; project_id: string | null; section_folder_id: string | null; updated_at: string; provider?: string; orbit_mode?: boolean }[];
  return json({
    conversations: rows.map((c) => ({
      id: c.id, title: c.title, modelId: c.model_id, projectId: c.project_id, sectionFolderId: c.section_folder_id, updatedAt: c.updated_at,
      ...(scope ? { app: c.orbit_mode ? "orbit" : c.provider } : {}),
    })),
  });
}
