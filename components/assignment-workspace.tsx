'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Course, CourseItem, CourseLaunch } from '@/lib/courses/types';
import { UPLOAD_FAILED, uploadFile } from '@/lib/files/upload-client';
import { courseFetch, reloadError, unsavedResult } from '@/lib/courses/network';
import { THEMES } from '@/config/themes';
import { isProvider, PROVIDERS } from '@/config/models';
import { ProviderLogo } from './provider-logo';
import { OrbitGlyph } from './app-rail';
import { CourseFileBrowser } from './course-file-browser';

type Folder = { id: string; name: string };
type FolderFile = { id: string; name: string; status: string; kind?: string; mime?: string; page_count?: number | null };
type FolderChat = { id: string; title: string; provider: string | null; orbit_mode: boolean; updated_at?: string };

/** Section workspace request (GET loads, POST creates the folder). Offline gives plain wording, never "Failed to fetch" (#145 COURSE-3). */
export async function sectionApi(path: string, method = 'GET') {
  const r = await courseFetch(path, { method }, unsavedResult(method));
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error === 'course_changed' ? 'This course changed in another window. Reload courses and try again.' : 'Could not load this assignment workspace. Please try again.');
  return data;
}

/**
 * An assignment's own workspace inside the course — "Drive meets chat": drop the instructions and any related files,
 * see the course files the AI also reads, and start or reopen this assignment's chats in Orbit or any of the four AIs.
 * The folder is created on first upload or chat, never by just looking.
 */
export function AssignmentWorkspace({ course, item, userId, ai, onAi, openFile, onLaunch, onCourse, active = true, singleAI = true }: {
  active?: boolean;
  /** #146 PR 10: false = the four separate chats are off: no AI picker, and every new chat starts in Orbit. */ singleAI?: boolean;
  course: Course; item: CourseItem; userId: string; ai: string; onAi: (ai: string) => void;
  openFile: (id: string) => void; onLaunch: (launch: CourseLaunch) => void; onCourse: (course: Course) => void;
}) {
  const [sectionTab, setSectionTab] = useState<'resources' | 'chats'>('resources');
  const [folder, setFolder] = useState<Folder | null>(null);
  const [files, setFiles] = useState<FolderFile[]>([]);
  const [chats, setChats] = useState<FolderChat[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const working = useRef(false);
  const base = `/api/courses/${course.id}/assignments/${item.id}`;

  const apply = useCallback((d: { folder: Folder | null; files: FolderFile[]; chats: FolderChat[]; course?: Course }) => {
    setFolder(d.folder); setFiles(d.files); setChats(d.chats);
    if (d.course) onCourse(d.course);
  }, [onCourse]);

  useEffect(() => {
    if (!active || busy) return;
    let alive = true;
    // A response captured before an upload/delete must never replace its newer results, and a failed reload after a
    // failed upload or removal keeps that more specific message (#145 PR 4 tester BUG-1).
    sectionApi(base).then(d => { if (alive && !working.current) { apply(d); setLoading(false); } }).catch(e => { if (alive && !working.current) { setError(current => reloadError(current, e.message)); setLoading(false); } });
    return () => { alive = false; };
  }, [base, apply, active, revision, busy]);

  async function ensure(): Promise<Folder> {
    if (folder) return folder;
    const d = await sectionApi(base, 'POST');
    apply(d);
    return d.folder;
  }
  async function upload(list: File[]) {
    if (!list.length || working.current || loading) return;
    working.current = true; setBusy(true);
    setError(''); setUploading(list.map(f => f.name));
    try {
      const f = await ensure();
      let added = 0;
      const failures: string[] = [];
      for (let n = 0; n < list.length; n++) {
        const file = list[n];
        try {
          const out = await uploadFile(file, userId, f.id);
          if (!('id' in out)) failures.push(`${file.name}: ${out.error}`);
          else { setFiles(old => [{ id: out.id, name: out.name, status: out.status, kind: out.kind, mime: out.mime, page_count: out.pageCount }, ...old]); added++; }
        } catch { failures.push(`${file.name}: ${UPLOAD_FAILED}`); }
        setUploading(list.slice(n + 1).map(file => file.name));
      }
      if (failures.length) setError(failures.join(' • '));
      if (added) window.dispatchEvent(new CustomEvent('orbit:folders-changed', { detail: { filesFor: f.id } }));
    } catch (e) {
      // The section folder couldn't be created first: name the files so the student knows none of them uploaded.
      const message = e instanceof Error ? e.message : UPLOAD_FAILED;
      setError(message ? `${list.map(f => f.name).join(', ')}: ${message}` : '');
    }
    finally { setUploading([]); working.current = false; setBusy(false); }
  }
  async function remove(file: FolderFile) {
    if (working.current) return;
    if (!window.confirm(`Remove ${file.name} from this assignment?`)) return;
    working.current = true;
    setBusy(true); setError('');
    try {
      const r = await courseFetch(`/api/files/${file.id}`, { method: 'DELETE' }, unsavedResult('DELETE'));
      if (!r.ok) throw new Error('Could not remove that file. Please try again.');
      setFiles(old => old.filter(f => f.id !== file.id));
      window.dispatchEvent(new CustomEvent('orbit:folders-changed', { detail: { filesFor: folder?.id } }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not remove that file. Please try again.'); }
    finally { working.current = false; setBusy(false); }
  }
  async function startChat() {
    if (working.current) return;
    working.current = true;
    setBusy(true); setError('');
    try {
      const f = await ensure();
      const hasFiles = files.length > 0;
      onLaunch({ course, item, folder: f, provider: singleAI ? ai : 'orbit', prompt: hasFiles ? `Help me get started on ${item.title}. Use the section resources and the course syllabus.` : `Help me get started on ${item.title}.` });
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { working.current = false; setBusy(false); }
  }

  const card = 'min-w-0 w-full max-w-full group relative flex items-center gap-3 rounded-2xl border border-line bg-surface-100 p-3 text-left transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-composer';

  return (
    <div className="mt-8 space-y-8">
      {error && <div role="alert" className="rounded-xl border border-line bg-surface-100 p-3 text-sm">{error} <button className="underline" disabled={busy} onClick={() => { setError(''); setRevision(v => v + 1); }}>Reload workspace</button></div>}

      <nav className="hub-tabs" aria-label="Section workspace"><button aria-current={sectionTab === 'resources' ? 'page' : undefined} onClick={() => setSectionTab('resources')}>Resources</button><button aria-current={sectionTab === 'chats' ? 'page' : undefined} onClick={() => setSectionTab('chats')}>Chats</button></nav>
      <div hidden={sectionTab !== 'resources'}><CourseFileBrowser
        title="Section resources" description=""
        searchLabel="Search section resources" assignment files={files} uploading={uploading}
        busy={busy} loading={loading} onUpload={list => void upload(list)}
        onOpen={openFile} onRemove={file => void remove(file)}
      />
      </div>
      {/* Chats stay scoped to this graded section. */}
      <section hidden={sectionTab !== 'chats'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-medium">Section chats</h3>
          {singleAI && <div className="section-ai-choices" role="group" aria-label="Choose an AI for this section">
            {(['orbit', ...PROVIDERS] as const).map(choice => <button key={choice} type="button" aria-label={choice === 'orbit' ? 'Orbit' : THEMES[choice].appName} title={choice === 'orbit' ? 'Orbit' : THEMES[choice].appName} aria-pressed={ai === choice} onClick={() => onAi(choice)} className="section-ai-choice">{choice === 'orbit' ? <OrbitGlyph size={20} /> : <ProviderLogo provider={choice} size={21} />}</button>)}
          </div>}
          <button disabled={busy || loading} onClick={startChat} className="orbit-send flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-50">
            Start chat
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {chats.map(c => (
            <button key={c.id} className={card} onClick={() => folder && onLaunch({ course, item, folder, provider: c.orbit_mode ? 'orbit' : c.provider ?? 'openai', conversationId: c.id, prompt: '' })}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-200">
                {c.orbit_mode ? <OrbitGlyph size={18} /> : isProvider(c.provider) ? <ProviderLogo provider={c.provider} size={18} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{c.title || 'Untitled chat'}</span>
                <span className="block text-xs text-ink-subtle">{c.orbit_mode ? 'Orbit' : isProvider(c.provider) ? THEMES[c.provider].appName : 'Chat'}{c.updated_at ? ` · ${new Date(c.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}</span>
              </span>
              <span aria-hidden className="text-ink-subtle transition-transform group-hover:translate-x-0.5">→</span>
            </button>
          ))}
        </div>
        {!loading && !chats.length && <p className="mt-3 text-sm text-ink-muted">No chats yet.</p>}
      </section>
    </div>
  );
}
