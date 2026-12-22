'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Course, CourseChat, CourseFile, CourseItem, CourseLaunch } from '@/lib/courses/types';
import { CourseBadge, DateTile, KIND_LABEL, ProgressBar, StatusPill, courseProgress, daysUntil, dueLabel, groupByDue } from './course-ui';
import { AssignmentWorkspace } from './assignment-workspace';
import { HubIcon, type IconName } from './course-hub-icons';
import { Wordmark } from './brand';
import './course-hub.css';
import './course-workspace-revamp.css';
import { CourseCalendar } from './course-calendar';
import { CourseQuiz } from './course-quiz';

export function HubEmpty({ icon = 'book', title, children, action }: { icon?: IconName; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="hub-empty"><span className="hub-empty-icon"><HubIcon name={icon} size={28} /></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}
function Search({ value, onChange, label }: { value: string; onChange: (s: string) => void; label: string }) {
  return <label className="hub-search"><HubIcon name="search" size={18} /><input aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} />{value && <button type="button" onClick={() => onChange('')} aria-label={`Clear ${label.toLowerCase()}`}><HubIcon name="close" size={16} /></button>}</label>;
}
function ViewToggle({ value, onChange }: { value: 'grid' | 'list'; onChange: (v: 'grid' | 'list') => void }) {
  return <div className="hub-toggle" aria-label="View layout">{(['grid', 'list'] as const).map(v => <button key={v} type="button" aria-label={`${v === 'grid' ? 'Grid' : 'List'} view`} aria-pressed={value === v} onClick={() => onChange(v)}><HubIcon name={v} size={17} /></button>)}</div>;
}
/** One task: the type badge, then the course name (on the dashboard) or the kind only when the badge doesn't already say it. */
export function TaskRow({ course, item, showCourse, onOpen }: { course: Course; item: CourseItem; showCourse?: boolean; onOpen: () => void }) {
  const badge = item.eventType ?? item.kind, kind = KIND_LABEL[item.kind];
  const meta = [showCourse ? course.name : badge.toLowerCase() === kind.toLowerCase() ? '' : kind, item.weight].filter(Boolean).join(' · ');
  return <button type="button" className="hub-task" onClick={onOpen}><DateTile due={item.due} urgent={item.status !== 'done' && !!item.due && daysUntil(item.due) <= 1} /><span className="hub-grow"><strong>{item.title}</strong><small><span className="section-type-badge" data-kind={item.eventType ?? item.kind}>{item.eventType ?? item.kind}</span>{meta}</small></span><span className="hub-task-meta"><StatusPill status={item.status} /><small>{item.status === 'done' ? 'Completed' : dueLabel(item)}</small></span><HubIcon name="arrow" size={16} /></button>;
}

/**
 * The typed name must match the course name, ignoring spaces at either end. Both sides are compared in Unicode NFC
 * with curly quotes (‘ ’ “ ”) read as straight ones and each dash (‐ ‑ ‒ – — ― −) read as one hyphen, so phone and
 * desktop keyboards both work (#145 COURSE-5). Letter case and the number of dashes count.
 */
const confirmText = (s: string) => s.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').trim();
export function courseNameMatches(typed: string, name: string) { const t = confirmText(typed); return t !== '' && t === confirmText(name); }

/** Typed-name confirmation for permanently deleting a course. Uses the native modal dialog, like the calendar event editor. */
export function DeleteCourseDialog({ course, onDelete, onClose }: { course: Course; onDelete: () => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), sending = useRef(false), retry = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState(''), [pending, setPending] = useState(false), [error, setError] = useState('');
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  const matches = courseNameMatches(typed, course.name);
  // The input and buttons were disabled during the request, so focus fell to the page; put it on Try again so Enter retries.
  useEffect(() => { if (error) retry.current?.focus(); }, [error]);
  const submit = async () => {
    if (!matches || sending.current) return;
    sending.current = true; setPending(true); setError('');
    // On success the course page unmounts this dialog, so state is only updated on failure.
    try { await onDelete(); } catch (e) { setError(e instanceof Error ? e.message : 'The course was not deleted. Please try again.'); sending.current = false; setPending(false); }
  };
  // The browser can close a modal without a cancellable event (a repeated Escape or a back gesture). Keep it open while
  // a delete is in flight so the student sees the result; otherwise treat it as Cancel so the menu can reopen it.
  const closed = () => { const d = ref.current; if (!d || d.open) return; if (sending.current) d.showModal(); else onClose(); };
  return <dialog ref={ref} className="workspace-dialog hub-delete-dialog" aria-busy={pending} aria-labelledby="delete-course-title" aria-describedby="delete-course-summary" aria-modal="true" onCancel={e => { e.preventDefault(); if (!sending.current) onClose(); }} onClose={closed}>
    <form onSubmit={e => { e.preventDefault(); void submit(); }}>
      <header><h2 id="delete-course-title">Delete {course.name}?</h2></header>
      <div id="delete-course-summary">
        <p className="hub-delete-warning">This permanently deletes the course. It can’t be undone.</p>
        <ul className="hub-delete-effects">
          <li>The course, its graded sections and the files uploaded to them are removed.</li>
          <li>Its chats are kept and stay in your chat history.</li>
          <li>Folders you made yourself and linked to this course are kept, with their files.</li>
          <li>Files attached to a chat, or used by another course, are kept.</li>
        </ul>
      </div>
      <label><span>Type <strong>{course.name}</strong> to confirm</span>
        <input value={typed} onChange={e => setTyped(e.target.value)} disabled={pending} autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus />
      </label>
      {pending && <p role="status" className="hub-delete-status"><span className="hub-spinner" />Deleting course…</p>}
      {error && <p role="alert" className="workspace-alert">{error}</p>}
      <footer><span className="hub-grow" /><button type="button" className="hub-button" disabled={pending} onClick={onClose}>Cancel</button><button ref={retry} type="submit" className="hub-button hub-danger-button" disabled={!matches || pending}>{pending ? 'Deleting…' : error ? 'Try again' : 'Delete course'}</button></footer>
    </form>
  </dialog>;
}

/** Short confirmation for archiving a course (reversible, so no typed name). Same modal pattern as DeleteCourseDialog. */
export function ArchiveCourseDialog({ course, onArchive, onClose }: { course: Course; onArchive: () => Promise<void>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), sending = useRef(false), retry = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  useEffect(() => { if (error) retry.current?.focus(); }, [error]);
  const submit = async () => {
    if (sending.current) return;
    sending.current = true; setPending(true); setError('');
    try { await onArchive(); } catch (e) { setError(e instanceof Error ? e.message : 'Nothing changed. Please try again.'); sending.current = false; setPending(false); }
  };
  const closed = () => { const d = ref.current; if (!d || d.open) return; if (sending.current) d.showModal(); else onClose(); };
  return <dialog ref={ref} className="workspace-dialog hub-delete-dialog" aria-busy={pending} aria-labelledby="archive-course-title" aria-describedby="archive-course-summary" aria-modal="true" onCancel={e => { e.preventDefault(); if (!sending.current) onClose(); }} onClose={closed}>
    <form onSubmit={e => { e.preventDefault(); void submit(); }}>
      <header><h2 id="archive-course-title">Archive {course.name}?</h2></header>
      <div id="archive-course-summary">
        <p className="hub-archive-lead">The course leaves your active lists: All courses, the course sidebar, Dashboard, Calendar and chat course lists.</p>
        <ul className="hub-delete-effects">
          <li>Nothing is deleted. Its sections, files and chats are kept.</li>
          <li>Its chats stay in your chat history.</li>
          <li>You can restore it any time from Archived courses at the bottom of All courses.</li>
        </ul>
      </div>
      {pending && <p role="status" className="hub-delete-status"><span className="hub-spinner" />Archiving course…</p>}
      {error && <p role="alert" className="workspace-alert">{error}</p>}
      <footer><span className="hub-grow" /><button type="button" className="hub-button" disabled={pending} onClick={onClose}>Cancel</button><button ref={retry} type="submit" className="hub-primary" disabled={pending} autoFocus>{pending ? 'Archiving…' : error ? 'Try again' : 'Archive course'}</button></footer>
    </form>
  </dialog>;
}

/** Restore button for an archived course, with its own progress and error state. */
function RestoreCourse({ course, label, disabled, onRestore }: { course: Course; label: string; disabled: boolean; onRestore: () => Promise<void> }) {
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  const sending = useRef(false), button = useRef<HTMLButtonElement>(null);
  // The button is disabled while restoring, so put focus back on it after a failure.
  useEffect(() => { if (error) button.current?.focus(); }, [error]);
  const run = async () => {
    if (sending.current) return;
    sending.current = true; setPending(true); setError('');
    try { await onRestore(); } catch (e) { setError(e instanceof Error ? e.message : 'Nothing changed. Please try again.'); } finally { sending.current = false; setPending(false); }
  };
  return <div className="hub-restore">
    <button ref={button} type="button" className="hub-button" aria-label={error ? `Try again: restore ${course.name}` : `${pending ? 'Restoring…' : label} ${course.name}`} disabled={disabled || pending} onClick={() => void run()}>{pending ? 'Restoring…' : error ? 'Try again' : label}</button>
    <span role="status" className="hub-restore-status">{pending ? 'Restoring…' : ''}</span>
    {error && <p role="alert" className="workspace-alert">{error}</p>}
  </div>;
}

const archivedOn = (at?: string | null, word = 'Archived') => at ? `${word} ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(at))}` : word;

/** "Course options" menu on the course page header, following the chat row menu pattern. */
function CourseOptions({ course, disabled, onDelete, onArchive }: { course: Course; disabled: boolean; onDelete: () => Promise<void>; onArchive?: () => Promise<void> }) {
  const [open, setOpen] = useState(false), [confirming, setConfirming] = useState<'archive' | 'delete' | null>(null);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), wasConfirming = useRef<typeof confirming>(null);
  // Return focus once the modal has closed and the page is no longer inert.
  useEffect(() => { if (wasConfirming.current && !confirming) trigger.current?.focus(); wasConfirming.current = confirming; }, [confirming]);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return <div ref={root} className="hub-course-options">
    <button ref={trigger} type="button" className="hub-icon-button" aria-haspopup="menu" aria-expanded={open} aria-label="Course options" title="Course options" disabled={disabled} onClick={() => setOpen(o => !o)}>
      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><circle cx="3.5" cy="8" r="1.3" fill="currentColor" /><circle cx="8" cy="8" r="1.3" fill="currentColor" /><circle cx="12.5" cy="8" r="1.3" fill="currentColor" /></svg>
    </button>
    {open && <div role="menu" aria-label="Course options" className="hub-course-menu">
      {onArchive && <button type="button" role="menuitem" onClick={() => { setOpen(false); setConfirming('archive'); }}><HubIcon name="book" size={16} />Archive course</button>}
      <button type="button" role="menuitem" className="hub-course-menu-danger" onClick={() => { setOpen(false); setConfirming('delete'); }}><HubIcon name="trash" size={16} />Delete course</button>
    </div>}
    {confirming === 'archive' && onArchive && <ArchiveCourseDialog course={course} onArchive={onArchive} onClose={() => setConfirming(null)} />}
    {confirming === 'delete' && <DeleteCourseDialog course={course} onDelete={onDelete} onClose={() => setConfirming(null)} />}
  </div>;
}

/** The four course tabs, in order. The id is also the label. */
export const COURSE_TABS: { id: CourseTab; icon: IconName }[] = [{ id: 'Overview', icon: 'home' }, { id: 'Assignments', icon: 'folder' }, { id: 'Quiz', icon: 'spark' }, { id: 'Details', icon: 'book' }];
export type CourseTab = 'Overview' | 'Assignments' | 'Quiz' | 'Details';

type HubProps = {
  courses: Course[]; course: Course | null; files: CourseFile[]; chats: CourseChat[]; item: CourseItem | null;
  tab: string; ai: string; /** #146 PR 10: false hides every AI picker (Orbit only). Defaults to true. */ singleAI?: boolean; loading: boolean; detailLoading: boolean; detailError: boolean; busy: boolean; active: boolean; userId: string; uploading: string[];
  onPick: (id: string | null) => void; onTab: (tab: string) => void; onItem: (item: CourseItem | null) => void; onAi: (ai: string) => void;
  /** onImport opens the one New course dialog (syllabus upload or manual entry), or, given a course, its revised-syllabus upload. */
  onChat: () => void; onLaunch: (launch: CourseLaunch) => void; onImport: (course?: Course) => void; onEdit: (course: Course) => void;
  onUpload: (files: File[]) => void; onOpenFile: (id: string) => void; onRemoveFile: (file: CourseFile) => void; onSource: (id: string) => void;
  onChatsChanged:()=>void; onStatus: (item: CourseItem, status: CourseItem['status']) => void; onCourse: (course: Course) => void; onRetryDetails: () => void;
  /** Permanently deletes the course; rejects with a message to show when it fails. */
  onDeleteCourse: (course: Course) => Promise<void>;
  /** The student's archived courses, newest archive first. */
  archived: Course[];
  /** Archives (true) or restores (false) the course; rejects with a message to show when it fails. */
  onArchiveCourse: (course: Course, archived: boolean) => Promise<void>;
  /** The course list never loaded (offline, 500, abort): show "Courses couldn’t load" instead of an empty state (#145 COURSE-3). */
  listFailed?: boolean;
  /** Reloads the course list after it couldn't load. */
  onReloadList?: () => void;
  /** Starting view; only used by tests. Students always start on the Dashboard. A course always opens on Overview. */
  initialView?: 'home' | 'week' | 'library';
};

export function CourseHub(p: HubProps) {
  const { course, files, item, tab, ai, busy } = p;
  const courses = p.courses.filter(c => Boolean(c.course_data));
  const [view, setView] = useState<'home' | 'week' | 'library'>(p.initialView ?? 'home'), [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState(''), [menu, setMenu] = useState(false);
  const archived = p.archived.filter(c => Boolean(c.course_data));
  // After a course is deleted, archived or restored, focus the page heading instead of leaving focus on removed controls.
  const focusHeading = useRef(false), heading = useRef<HTMLHeadingElement>(null), courseHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const el = course ? courseHeading.current : heading.current; if (focusHeading.current && el) { focusHeading.current = false; el.focus(); } });
  const restore = (c: Course) => async () => { await p.onArchiveCourse(c, false); focusHeading.current = true; };
  const [taskQuery, setTaskQuery] = useState(''), [status, setStatus] = useState('all');
  const items = course?.course_data?.items ?? [];
  const unfinished = (list: Course[]) => list.flatMap(c => (c.course_data?.items ?? []).filter(i => i.kind !== 'topic' && i.status !== 'done').map(i => ({ c, i }))).sort((a, b) => (a.i.due ?? '9999').localeCompare(b.i.due ?? '9999'));
  // Cross-course views (Dashboard, Calendar, On your horizon) use active courses only; a course page uses its own items, archived or not.
  const work = unfinished(courses), courseWork = course ? unfinished([course]) : [];
  const visibleCourses = courses.filter(c => c.name.toLowerCase().includes(query.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const home = (next: typeof view) => { p.onPick(null); setView(next); setMenu(false); };
  const pick = (id: string) => { p.onPick(id); setMenu(false); setTaskQuery(''); setStatus('all'); };
  const openItem = (c: Course, i: CourseItem) => { if (course?.id !== c.id) pick(c.id); p.onItem(i); p.onTab('Assignments'); };
  const task = (c: Course, i: CourseItem, showCourse = false) => <TaskRow key={`${c.id}-${i.id ?? i.title}`} course={c} item={i} showCourse={showCourse} onOpen={() => openItem(c, i)} />;
  const cards = (list: Course[]) => <div className={`hub-course-cards hub-course-${layout}`}>{list.map(c => {
    const next = work.find(w => w.c.id === c.id)?.i;
    const progress = courseProgress(c);
    return <button key={c.id} className="hub-course-card" disabled={busy} onClick={() => pick(c.id)}>
      <div className="hub-course-cover"><CourseBadge course={c} size={44} /><span>{c.course_data?.term || 'Course workspace'}</span><HubIcon name="arrow" size={18} /></div>
      <div className="hub-course-body"><h3>{c.name}</h3>{c.course_data?.instructor && <p>{c.course_data.instructor}</p>}<ProgressBar course={c} /><small>{next ? `${next.title} · ${dueLabel(next)}` : progress.total ? 'All graded work completed' : 'Add your first assignment'}</small></div>
    </button>;
  })}</div>;

  return <div className="courses-hub" data-page={course ? 'course' : 'hub'}>
    <header className="hub-header"><button className="hub-icon-button hub-mobile-toggle" aria-label={menu ? 'Close course navigation' : 'Open course navigation'} aria-expanded={menu} aria-controls="hub-navigation" onClick={() => setMenu(!menu)}><HubIcon name={menu ? 'close' : 'menu'} /></button><Wordmark /><span className="hub-header-divider" /><span className="hub-header-title">Courses</span><span className="hub-grow" /><button className="hub-button" onClick={p.onChat}><HubIcon name="chat" size={17} /><span>Back to chat</span></button></header>
    <div className="hub-layout">
      <aside id="hub-navigation" className={`hub-sidebar ${menu ? 'is-open' : ''}`}>
        <button type="button" className="hub-new" disabled={busy} onClick={() => { setMenu(false); p.onImport(); }}><HubIcon name="plus" size={23} />New course</button>
        <nav aria-label="Academic hub">{([{ id: 'home', label: 'Dashboard', icon: 'home' }, { id: 'week', label: 'Calendar', icon: 'calendar' }, { id: 'library', label: 'All courses', icon: 'book' }] as const).map(n => <button key={n.id} disabled={busy} aria-current={!course && view === n.id ? 'page' : undefined} onClick={() => home(n.id)}><HubIcon name={n.icon} size={19} />{n.label}{n.id === 'library' && <span className="hub-count">{courses.length}</span>}</button>)}</nav>
        <div className="hub-sidebar-title">Your courses</div><nav aria-label="Your courses">{courses.map(c => <button key={c.id} disabled={busy} aria-current={course?.id === c.id ? 'page' : undefined} onClick={() => pick(c.id)} title={c.name}><CourseBadge course={c} size={32} /><span className="hub-grow">{c.name}</span></button>)}</nav>
        {!courses.length && !p.loading && !p.listFailed && <p className="hub-sidebar-empty">Your courses will appear here.</p>}
      </aside>
      <main className="hub-main" aria-busy={p.loading}>
        {p.loading ? <div className="hub-loading" role="status"><span className="hub-spinner" />Loading your workspace…<div className="hub-skeleton-grid">{[0, 1, 2].map(n => <div key={n} className="pending-line" />)}</div></div> : !course ? <>
          <div className="hub-page-heading"><div><h1 ref={heading} tabIndex={-1}>{view === 'home' ? 'Dashboard' : view === 'week' ? 'Your calendar' : 'All courses'}</h1>{view !== 'home' && <p>{view === 'week' ? 'See what’s coming up and pick your next step.' : 'Everything you need for each class, in one place.'}</p>}</div></div>
          {p.listFailed ? <div role="alert"><HubEmpty title="Courses couldn’t load" action={<button type="button" className="hub-button" disabled={busy} onClick={p.onReloadList}>Reload</button>}>Your saved courses are still there. Reload when your connection is ready.</HubEmpty></div> : <>
          {view==='home'&&work.length>0&&<div className="workspace-dashboard-priorities">{[{label:'Overdue',rows:work.filter(w=>w.i.due&&daysUntil(w.i.due)<0)},{label:'Today',rows:work.filter(w=>w.i.due&&daysUntil(w.i.due)===0)},{label:'Coming up',rows:work.filter(w=>w.i.due&&daysUntil(w.i.due)>0)}].map(group=><section className="hub-panel" data-priority={group.label} key={group.label}><div className="hub-section-heading"><h2>{group.label}</h2><span className="hub-count">{group.rows.length}</span></div>{group.rows.slice(0,3).map(w=>task(w.c,w.i,true))}{!group.rows.length&&<p className="hub-muted">Nothing here right now.</p>}</section>)}</div>}
          {view === 'week' ? <>
            <CourseCalendar courses={courses} onSection={openItem} active={p.active}/>
            <div className="hub-stats">{[{ title: 'Due in the next 7 days', n: work.filter(w => w.i.due && daysUntil(w.i.due) >= 0 && daysUntil(w.i.due) < 7).length }, { title: 'Overdue', n: work.filter(w => w.i.due && daysUntil(w.i.due) < 0).length }, { title: 'Needs a date', n: work.filter(w => !w.i.due).length }].map(s => <div className="hub-panel" key={s.title}><span>{s.title}</span><strong>{s.n}</strong></div>)}</div>
            {work.length ? groupByDue(work, w => w.i.due).map(g => <section className="hub-panel hub-agenda" key={g.label}><div className="hub-section-heading"><h2>{g.label}</h2><span className="hub-count">{g.rows.length}</span></div>{g.rows.map(w => task(w.c, w.i, true))}</section>) : <HubEmpty icon="check" title="Room to breathe" action={<button className="hub-button" onClick={() => home('library')}>Browse courses</button>}>There are no unfinished assignments or exams. Add or review deadlines inside a course.</HubEmpty>}
          </> : <>
            <div className="hub-section-heading"><h2>{view === 'home' ? 'Your courses' : 'Course library'}</h2>{courses.length > 0 && <ViewToggle value={layout} onChange={setLayout} />}</div>
            {courses.length > 0 && <div className="hub-toolbar"><Search value={query} onChange={setQuery} label="Search courses" /><span className="hub-sort-label">Name · A–Z</span></div>}
            {visibleCourses.length ? cards(visibleCourses) : !courses.length && archived.length ? <HubEmpty icon="book" title="No active courses" action={view === 'home' ? <button className="hub-primary" onClick={() => home('library')}>View archived courses</button> : undefined}>{view === 'home' ? 'Your archived courses are in All courses, where you can restore them. To start another, use New course.' : 'Your archived courses are listed below. Restore one, or use New course to start another.'}</HubEmpty> : <HubEmpty icon={courses.length ? 'search' : 'book'} title={courses.length ? 'No matching courses' : 'Your semester starts here'} action={courses.length ? <button className="hub-primary" onClick={() => setQuery('')}>Clear filters</button> : undefined}>{courses.length ? 'Try a different course name.' : 'Use New course to add your first one from a syllabus or by hand. It keeps assignments, materials and AI conversations together.'}</HubEmpty>}
            {view === 'library' && archived.length > 0 && <section className="hub-panel hub-archived" aria-labelledby="archived-courses-title">
              <div className="hub-section-heading"><div><h2 id="archived-courses-title">Archived courses</h2><p>Hidden from your active lists. Nothing in them was deleted.</p></div><span className="hub-count">{archived.length}</span></div>
              <ul className="hub-archived-list">{archived.map(c => <li key={c.id} className="hub-archived-row">
                <CourseBadge course={c} size={36} />
                <div className="hub-grow"><button type="button" className="hub-archived-name" disabled={busy} onClick={() => pick(c.id)}>{c.name}</button><small>{[c.course_data?.term, archivedOn(c.archived_at)].filter(Boolean).join(' · ')}</small></div>
                <RestoreCourse course={c} label="Restore" disabled={busy} onRestore={restore(c)} />
              </li>)}</ul>
            </section>}
            {view === 'home' && work.length > 0 && <section className="hub-panel hub-agenda"><div className="hub-section-heading"><div><h2>On your horizon</h2><p>Your next assignments and exams across courses.</p></div></div>{work.slice(0, 4).map(w => task(w.c, w.i, true))}</section>}
          </>}
          </>}
        </> : <>
          <div className="hub-breadcrumb"><button onClick={() => home('library')}>All courses</button><span>/</span><span>{course.course_data?.term || 'Course workspace'}</span></div>
          <div className="hub-page-heading hub-course-heading"><CourseBadge course={course} size={56} /><div className="hub-grow"><h1 ref={courseHeading} tabIndex={-1}>{course.name}</h1>{(course.course_data?.instructor || course.course_data?.schedule) && <p>{[course.course_data?.instructor, course.course_data?.schedule].filter(Boolean).join(' · ')}</p>}</div><CourseOptions key={course.id} course={course} disabled={busy} onDelete={async () => { await p.onDeleteCourse(course); focusHeading.current = true; setView('library'); setMenu(false); }}
            onArchive={course.archived_at ? undefined : async () => { await p.onArchiveCourse(course, true); focusHeading.current = true; setView('library'); setMenu(false); }} /></div>
          {course.archived_at && <div className="hub-archived-banner" role="note"><p>This course is archived ({archivedOn(course.archived_at, 'archived')}). It’s hidden from your active lists; nothing in it was deleted.</p><RestoreCourse course={course} label="Restore course" disabled={busy} onRestore={restore(course)} /></div>}
          <nav className="hub-tabs" aria-label="Course sections">{COURSE_TABS.map(t => <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => { p.onTab(t.id); p.onItem(null); }}><HubIcon name={t.icon} size={17} />{t.id}</button>)}</nav>
          <div className="hub-content" key={`${course.id}-${tab}`}>
          {tab === 'Overview' && <>
            <div className="hub-overview-grid"><section className="hub-panel"><div className="hub-section-heading"><h2>Key tasks</h2><button className="hub-link" onClick={() => p.onTab('Assignments')}>View all →</button></div>{groupByDue(courseWork,w=>w.i.due).map(group=><div key={group.label}><h3 className="workspace-task-group">{group.label}</h3>{group.rows.slice(0,3).map(w=>task(course,w.i))}</div>)}{!courseWork.length && <HubEmpty icon="check" title="Nothing outstanding">Add assignments or review your syllabus to plan what comes next.</HubEmpty>}</section>
            <section className="hub-panel hub-course-info"><h2>Course at a glance</h2><ProgressBar course={course} /><dl>{(['instructor', 'schedule', 'officeHours'] as const).map(k => <div key={k}><dt>{k === 'officeHours' ? 'Office hours' : k === 'instructor' ? 'Instructor' : 'Class schedule'}</dt><dd>{course.course_data?.[k] || 'Not added yet'}</dd></div>)}</dl><button className="hub-button" disabled={busy} onClick={() => p.onEdit(course)}>Edit course details</button></section></div>
            <CourseCalendar courses={course.archived_at ? [...courses, course] : courses} courseId={course.id} onSection={openItem} active={p.active}/>
          </>}
          {tab === 'Assignments' && (item ? <>
            <button className="hub-link" onClick={() => p.onItem(null)}>← Assignments</button><div className="hub-assignment-header"><div><span className="hub-label">{item.kind === 'exam' ? 'Exam workspace' : 'Assignment workspace'}</span><h2>{item.title}</h2><p>{item.due ? `Due ${item.due}` : 'Date unconfirmed'}{item.weight ? ` · ${item.weight} of grade` : ''}</p></div><label className="hub-status-label" data-status={item.status}><span>Progress</span><select className="hub-select" disabled={busy} aria-label="Assignment progress" value={item.status} onChange={e => p.onStatus(item, e.target.value as CourseItem['status'])}><option value="todo">Not started</option><option value="doing">In progress</option><option value="done">Completed</option></select></label></div>
            <div className="hub-panel"><h3>Instructions & requirements</h3><p className="hub-requirements">{item.details || 'Upload the assignment instructions below to give your AI the details.'}</p>{item.sourceId && <button className="hub-link" onClick={() => p.onSource(item.sourceId!)}>View syllabus evidence →</button>}</div>
            {item.id ? <AssignmentWorkspace key={`${course.id}-${item.id}`} active={p.active} course={course} item={items.find(i => i.id === item.id) ?? item} userId={p.userId} ai={ai} singleAI={p.singleAI} onAi={p.onAi} openFile={p.onOpenFile} onLaunch={p.onLaunch} onCourse={p.onCourse} /> : <p className="hub-notice">Save this course to create an assignment workspace.</p>}
          </> : <section><div className="hub-section-heading"><h2>Assignments</h2><button className="hub-button" disabled={busy} onClick={() => p.onEdit(course)}>Manage assignments</button></div><div className="hub-toolbar"><Search value={taskQuery} onChange={setTaskQuery} label="Search assignments" /><select className="hub-select" aria-label="Filter assignments" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All progress</option><option value="todo">Not started</option><option value="doing">In progress</option><option value="done">Completed</option></select></div>
            {(() => { const matches = items.filter(i => i.kind !== 'topic' && i.title.toLowerCase().includes(taskQuery.toLowerCase()) && (status === 'all' || i.status === status)).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')); return matches.length ? <div className="hub-panel hub-assignment-list">{matches.map(i => task(course, i))}</div> : <HubEmpty icon="calendar" title="No assignments to show" action={<button className="hub-button" onClick={() => p.onEdit(course)}>Manage assignments</button>}>Add graded work or change your search and progress filters.</HubEmpty>; })()}
          </section>)}
          {(tab === 'Quiz') && (p.detailLoading ? <div className="hub-loading" role="status"><span className="hub-spinner" />Loading course materials and chats…</div> : p.detailError ? <HubEmpty title="Course contents couldn’t load" action={<button className="hub-button" onClick={p.onRetryDetails}>Try again</button>}>Your saved work is still there. Retry when your connection is ready.</HubEmpty> : <>
            {tab === 'Quiz' && <CourseQuiz key={course.id} course={course} ai={ai} singleAI={p.singleAI} onAi={p.onAi} onCourse={p.onCourse} onLaunch={p.onLaunch} onSessionSaved={p.onChatsChanged} active={p.active}/>}
          </>)}
          {tab === 'Details' && <section><div className="hub-section-heading"><div><h2>Syllabus</h2></div><button className="hub-button" disabled={busy} onClick={() => p.onImport(course)}><HubIcon name="upload" size={17} />{course.syllabus_id ? 'Upload revision' : 'Add syllabus'}</button></div>
            <p className="hub-notice">The syllabus is shared with every graded section. Upload other materials inside the section they belong to.</p><div className="hub-panel hub-syllabus-card"><span className="hub-syllabus-icon"><HubIcon name="book" size={38} /></span><div className="hub-grow"><h3>{course.syllabus_id ? 'Original syllabus' : 'No syllabus attached yet'}</h3><p>{course.syllabus_id ? 'Review the document behind your course details and deadlines.' : 'Upload one to draft assignments, exams, and course information.'}</p></div>{course.syllabus_id && <button className="hub-primary" onClick={() => p.onOpenFile(course.syllabus_id!)}>Open document<HubIcon name="arrow" size={17} /></button>}</div>
            <div className="hub-panel"><div className="hub-section-heading"><div><h2>Reviewed course details</h2><p>Check dates and requirements against your syllabus.</p></div><button className="hub-button" disabled={busy} onClick={() => p.onEdit(course)}>Review & edit</button></div><dl className="hub-syllabus-stats"><div><dt>Assignments</dt><dd>{items.filter(i => i.kind === 'assignment').length}</dd></div><div><dt>Exams</dt><dd>{items.filter(i => i.kind === 'exam').length}</dd></div><div><dt>Topics</dt><dd>{items.filter(i => i.kind === 'topic').length}</dd></div><div><dt>Unconfirmed dates</dt><dd>{items.filter(i => i.kind !== 'topic' && !i.due).length}</dd></div></dl></div>
            {files.some(f => f.id !== course.syllabus_id) && <details className="hub-panel"><summary>Previously saved course files</summary><p className="hub-muted">These older files are preserved. Upload a copy inside a section to use it there.</p>{files.filter(f => f.id !== course.syllabus_id).map(f => <button key={f.id} className="hub-chat-row" onClick={() => p.onOpenFile(f.id)}>{f.name}</button>)}</details>}
            {items.some(i => i.kind === 'topic') && <section className="hub-panel"><h2>Topics from the syllabus</h2>{items.filter(i => i.kind === 'topic').map((i, n) => <div className="hub-topic" key={i.id ?? n}><span>{String(n + 1).padStart(2, '0')}</span><div><h3>{i.title}</h3><p>{i.details}</p></div>{i.sourceId && <button className="hub-link" onClick={() => p.onSource(i.sourceId!)}>Source</button>}</div>)}</section>}
          </section>}
          </div>
        </>}
      </main>
    </div>
  </div>;
}
