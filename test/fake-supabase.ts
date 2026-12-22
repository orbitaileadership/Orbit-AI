// Tiny in-memory stand-in for the Supabase query builder, enough for route tests. Not RLS-aware:
// it holds one user's rows, which is what RLS would expose.
type Row = Record<string, unknown>;
const jsonContains = (a: unknown, b: unknown): boolean =>
  Array.isArray(b) ? Array.isArray(a) && b.every((x) => a.some((y) => jsonContains(y, x)))
    : b && typeof b === "object" ? Boolean(a) && typeof a === "object" && !Array.isArray(a) && Object.entries(b).every(([k, x]) => jsonContains((a as Row)[k], x))
    : a === b;

export function fakeSupabase(tables: Record<string, Row[]> = {}, rowCaps: Record<string, number> = {}, options: { groupCourseChats?: boolean; missingColumns?: string[]; honorLimit?: boolean } = {}) {
  let seq = 0;
  const db: Record<string, Row[]> = { conversations: [], messages: [], projects: [], files: [], file_chunks: [], ...tables };
  const storage: Record<string, { bytes: Uint8Array; type: string; sizeOverride?: number }> = {};
  const storageCalls = { downloads: 0 };
  const uuid = () => crypto.randomUUID();

  class Q {
    private filters: ((r: Row) => boolean)[] = [];
    private op: "select" | "insert" | "update" | "delete" = "select";
    private payload: Row | Row[] | null = null;
    private ordering: {column: string; descending: boolean}[] = [];
    private returning = false;
    private exactCount = false;
    private bounds: [number, number] | null = null;
    // Simulates a column whose migration has not been applied: any query that names it fails like Postgres (42703).
    private missing: string | null = null;
    private uses(columns: string[]) { this.missing ??= options.missingColumns?.find((c) => columns.includes(c)) ?? null; }
    private get missingError() { return { code: "42703", message: `column ${this.table}.${this.missing} does not exist` }; }
    constructor(private table: string) {}
    select(_columns?: string, options?: { count?: string }) { if (this.op !== "select") this.returning = true; this.exactCount = options?.count === "exact"; this.uses((_columns ?? "").split(",").map((c) => c.trim())); return this; }
    insert(p: Row | Row[]) { this.op = "insert"; this.payload = p; return this; }
    // upsert with ignoreDuplicates: rows matching an existing row on the onConflict columns are skipped
    upsert(p: Row | Row[], o: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
      const cols = (o.onConflict ?? "id").split(",");
      const t = (db[this.table] ??= []);
      const rows = (Array.isArray(p) ? p : [p]).filter((r) => !t.some((x) => cols.every((c) => x[c] === r[c] && r[c] != null)));
      this.op = "insert"; this.payload = rows; return this;
    }
    update(p: Row) { this.op = "update"; this.payload = p; this.uses(Object.keys(p)); return this; }
    delete() { this.op = "delete"; return this; }
    eq(c: string, v: unknown) { this.uses([c]); this.filters.push((r) => (c.includes("->>") ? (r[c.split("->>")[0]] as Record<string,unknown>|undefined)?.[c.split("->>")[1]] : r[c]) === v); return this; }
    lt(c:string,v:string){this.filters.push(r=>String(r[c])<v);return this;}
    gt(c: string, v: number) { this.filters.push((r) => (r[c] as number) > v); return this; }
    // neq; "{}" is Postgres's empty array, so neq("col", "{}") keeps rows whose array has items (null never matches)
    neq(c: string, v: unknown) { this.uses([c]); this.filters.push((r) => (v === "{}" ? Array.isArray(r[c]) && (r[c] as unknown[]).length > 0 : r[c] != null && r[c] !== v)); return this; }
    in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
    // jsonb containment (@>): every key, and every array item, of v is in the column's value
    contains(c: string, v: unknown) { this.uses([c]); this.filters.push((r) => jsonContains(r[c], v)); return this; }
    is(c: string, v: null) { this.uses([c]); this.filters.push((r) => (r[c] ?? null) === v); return this; }
    or(expr: string) {
      // supports "a.eq.x,b.eq.y" and "a.is.null"
      const parts = expr.split(",").map((p) => p.split("."));
      this.filters.push((r) => parts.some(([c, op, v]) => (op === "is" ? (r[c] ?? null) === null : String(r[c]) === v)));
      return this;
    }
    order(c: string,o?:{ascending?:boolean}) { this.ordering.push({column:c,descending:o?.ascending===false}); return this; }
    // limit() is ignored unless honorLimit is set (opt-in, so existing tests keep their behaviour).
    private limitRows: number | null = null;
    limit(n?: number) { if (options.honorLimit && typeof n === "number") this.limitRows = n; return this; }
    range(from: number, to: number) { this.bounds = [from, to]; return this; }
    private run(): Row[] {
      const t = (db[this.table] ??= []);
      if (this.op === "insert") {
        const defaults: Row = this.table === "messages" ? { status: "complete", kind: "text", attachment_ids: [] } : this.table === "conversations" ? { mode: "chat", course_only: false, summary: null, summary_upto: null, project_id: null } : {};
        const rows: Row[] = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((r) => ({
          id: uuid(), seq: ++seq, ...defaults, ...r,
        }));
        if (options.groupCourseChats && this.table === "conversations") for (const row of rows) {
          const project = db.projects.find((p) => p.id === row.project_id && p.user_id === row.user_id);
          if (project?.is_folder && project.parent_course_id) {
            row.section_folder_id = project.id;
            row.project_id = project.parent_course_id;
          }
        }
        t.push(...rows);
        return rows;
      }
      const hit = t.filter((r) => this.filters.every((f) => f(r)));
      if (this.op === "update") hit.forEach((r) => Object.assign(r, this.payload));
      if (this.op === "delete") db[this.table] = t.filter((r) => !hit.includes(r));
      if (this.ordering.length) hit.sort((a,b)=>{ for (const {column,descending} of this.ordering) { const x=a[column] as string|number,y=b[column] as string|number; const n=x===y?0:x<y?-1:1; if(n)return descending?-n:n; } return 0; });
      const bounded = this.bounds ? hit.slice(this.bounds[0], this.bounds[1] + 1) : hit;
      return this.limitRows !== null && this.op === "select" ? bounded.slice(0, this.limitRows) : bounded;
    }
    async single() { if (this.missing) return { data: null, error: this.missingError }; const r = this.run(); return { data: r[0] ?? null, error: r[0] ? null : { message: "none" } }; }
    async maybeSingle() { if (this.missing) return { data: null, error: this.missingError }; return { data: this.run()[0] ?? null, error: null }; }
    then(ok?: (v: { data: Row[]; error: null; count: number | null }) => unknown, bad?: (e: unknown) => unknown) {
      if (this.missing) return Promise.resolve({ data: null, error: this.missingError, count: null } as unknown as { data: Row[]; error: null; count: number | null }).then(ok, bad);
      const rows = this.run();
      return Promise.resolve({ data: this.op === "select" ? rows.slice(0, rowCaps[this.table] ?? rows.length) : rows, error: null as null, count: this.exactCount ? rows.length : null }).then(ok, bad);
    }
  }
  const client = {
    from: (t: string) => new Q(t),
    // search_chunks stand-in: rows whose content shares any word with the query
    rpc: async (_fn: string, a: { p_query: string; p_file_ids: string[]; p_limit: number }) => {
      const words = a.p_query.toLowerCase().match(/[a-z]{4,}/g) ?? [];
      const hits = db.file_chunks.filter((c) => a.p_file_ids.includes(c.file_id as string) && words.some((w) => (c.content as string).toLowerCase().includes(w)));
      return { data: hits.slice(0, a.p_limit), error: null };
    },
    storage: {
      from: () => ({
        info: async (path: string) => (storage[path] ? { data: { size: storage[path].sizeOverride ?? storage[path].bytes.length, contentType: storage[path].type }, error: null } : { data: null, error: { message: "missing" } }),
        download: async (path: string) => { storageCalls.downloads++; return storage[path] ? { data: new Blob([storage[path].bytes as BlobPart], { type: storage[path].type }), error: null } : { data: null, error: { message: "missing" } }; },
        createSignedUrl: async (path: string) => (storage[path] ? { data: { signedUrl: `https://example.invalid/${encodeURIComponent(path)}` }, error: null } : { data: null, error: { message: "missing" } }),
        remove: async (paths: string[]) => { paths.forEach((p) => delete storage[p]); return { data: null, error: null }; },
        createSignedUrls: async () => ({ data: [], error: null }),
      }),
    },
  };
  return { client, db, storage, storageCalls };
}
