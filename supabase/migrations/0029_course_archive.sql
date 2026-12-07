-- Course archive (#133 PR 2). A student can archive a course to hide it from active course lists and restore it later.
-- Nullable, no default and no backfill: every existing course stays active. The existing "own projects" RLS policy
-- (0001) covers the new column; no policy, trigger, function or grant changes.
-- Rollback (revert the app code first): alter table public.projects drop column if exists archived_at;
alter table public.projects add column if not exists archived_at timestamptz;
