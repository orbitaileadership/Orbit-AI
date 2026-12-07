'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mergeRevision } from '@/lib/courses/parse';
import { uploadFile } from '@/lib/files/upload-client';
import type { Course, CourseChat, CourseDraft, CourseFile, CourseItem, CourseLaunch } from '@/lib/courses/types';
import { CourseHub } from './course-hub';
import { DocumentPreview } from './document-preview';

const button='rounded-full border border-line px-3.5 py-2 text-sm transition hover:bg-surface-200 disabled:opacity-50';
const field='mt-1 w-full rounded-xl border border-line bg-surface-100 px-3 py-2 text-sm text-ink outline-none focus:border-line-strong';
const empty=():CourseDraft=>({name:'',term:'',instructor:'',schedule:'',officeHours:'',items:[]});
const errors:Record<string,string>={extraction_busy:'This syllabus is already being processed. Wait a moment and try again; another extraction has not been started.',confirm_failed:'The course could not be confirmed. It may have changed in another window. Reload courses and review again.',draft_target_changed:'This upload belongs to a different import. Choose the file again.',db_setup:'Courses needs a database update. Ask the team to apply migration 0015.',course_changed:'This course changed in another window. Reload it before saving again.',text_syllabus_required:'This file could not be read. Upload a PDF, DOCX, or TXT syllabus, or create the course manually.',syllabus_pdf_unreadable:'Some syllabus pages could not be read clearly. Try a clearer PDF or an unlocked copy. No course was created.',syllabus_pdf_too_large:'This PDF exceeds the 20 MB or 20 visual-page limit. Upload a smaller syllabus PDF, or create the course manually.',syllabus_too_large:'This syllabus is too long for one extraction. Upload a shorter syllabus or create the course manually.',extraction_not_enabled:'AI extraction is not enabled in this environment. You can create a course manually.',budget:'Your allowance cannot cover this extraction.',rate_limited:'Please wait a minute before trying again.',provider_unavailable:'The syllabus model is unavailable. Please try later.',extraction_incomplete:'The extraction did not finish. No course was created. The attempted call may use allowance.',extraction_failed:'The syllabus could not be extracted. The attempted call may use allowance. Try later or create the course manually.',invalid_draft:'Please check the course fields and dates before saving.',invalid_source:'An extracted source could not be verified. No course was created.'};
const deleteErrors:Record<string,string>={not_found:'This course could not be found. It may already have been deleted. Close this and reload your courses.',load_failed:'Nothing was deleted: Orbit could not check all of this course’s files. Please try again.',delete_failed:'The course was not deleted. Some of its files may already have been removed or kept for chats. Try again to finish deleting it.',db_setup:errors.db_setup};
const archiveErrors:Record<string,string>={not_found:'This course could not be found, so nothing changed. Reload your courses.',db_setup:'Archiving needs a database update (migration 0029) that isn’t installed yet. Nothing changed.'};
async function api(path:string,body?:object,method='POST'){
 const r=await fetch(path,body?{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
 const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(errors[data.error]??data.message??'Could not complete that action. Please try again.');return data;
}
function due(item:CourseItem){return item.due?new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(`${item.due}T12:00:00Z`)):'Date unconfirmed';}
/** Big drop target for a syllabus: the fastest way to create a course. */
function SyllabusDrop({onFile,onPick,disabled}:{onFile:(f:File)=>void;onPick:()=>void;disabled?:boolean}){
 const [over,setOver]=useState(false);
 return <button type="button" disabled={disabled} onClick={onPick} onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={()=>setOver(false)}
  onDrop={e=>{e.preventDefault();setOver(false);const f=e.dataTransfer.files?.[0];if(f&&!disabled)onFile(f);}}
  className={`group flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition disabled:opacity-50 ${over?'border-brand bg-info-surface':'border-line-strong hover:border-brand hover:bg-surface-100'}`}>
  <span className="orbit-send grid h-12 w-12 place-items-center rounded-2xl text-white transition-transform group-hover:-translate-y-0.5"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
  <span className="text-lg font-medium text-ink">Drop your syllabus here</span>
  <span className="max-w-md text-sm text-ink-muted">PDF, DOCX or TXT. Orbit reads it once and drafts your course: assignments, exams, weights and weekly topics. You review everything before it’s saved, then chat about it with Orbit, ChatGPT, Claude, Gemini or Grok.</span>
 </button>;
}
export function CourseWorkspace({userId,onChat,onLaunch,active=true}:{active?:boolean;userId:string;onChat:()=>void;onLaunch:(launch:CourseLaunch)=>void}) {
 const [courses,setCourses]=useState<Course[]>([]),[selected,setSelected]=useState<string|null>(null),[tab,setTab]=useState('Dashboard');
 const [item,setItem]=useState<CourseItem|null>(null),[ai,setAi]=useState('orbit');
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [draft,setDraft]=useState<CourseDraft|null>(null),[draftFile,setDraftFile]=useState<string|null>(null),[editing,setEditing]=useState<Course|null>(null);
 const [importing,setImporting]=useState(false),[uploaded,setUploaded]=useState<string|null>(null),[source,setSource]=useState<{content:string;page:number|null;file_id:string}|null>(null);
 const [revision,setRevision]=useState<Course|null>(null),[uploading,setUploading]=useState<string[]>([]);
 const [previewFileId,setPreviewFileId]=useState<string|null>(null);
 const [details,setDetails]=useState<{id:string;files:CourseFile[];chats:CourseChat[];error:boolean}|null>(null),[refresh,setRefresh]=useState(0);
 const reviewRef=useRef<HTMLDivElement>(null),syllabusInput=useRef<HTMLInputElement>(null),operation=useRef(false);
 const [archived,setArchived]=useState<Course[]>([]);
 const course=courses.find(c=>c.id===selected)??archived.find(c=>c.id===selected)??null;
 const files=details?.id===selected?details.files:[],chats=details?.id===selected?details.chats:[];
 const closeReview=useCallback(()=>{setDraft(null);setDraftFile(null);setEditing(null);setRevision(null);setUploaded(null);setImporting(false);setSource(null);setError('');},[]);
 const modalOpen=Boolean(draft||importing);
 useEffect(()=>{if(!modalOpen||!active)return;const previous=document.activeElement as HTMLElement|null;const panel=reviewRef.current;panel?.querySelector<HTMLElement>("button,input")?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!operation.current)closeReview();if(e.key!=='Tab'||!panel)return;const controls=Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]'));const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus();};},[modalOpen,active,closeReview]);
 const load=useCallback(async()=>{const d=await api('/api/courses');setCourses(d.courses);setArchived(d.archived??[]);setLoading(false);},[]);
 useEffect(()=>{let alive=true;if(!active||busy)return;api('/api/courses').then(d=>{if(alive&&!operation.current){setCourses(d.courses);setArchived(d.archived??[]);setLoading(false);}}).catch(e=>{if(alive&&!operation.current){setError(e.message);setLoading(false);}});return()=>{alive=false;};},[active,busy]);
 useEffect(()=>{let alive=true;if(!selected||!active||busy)return;api(`/api/courses/${selected}`).then(d=>{if(alive&&!operation.current)setDetails({id:selected,files:d.files,chats:d.chats,error:false});}).catch(()=>{if(alive&&!operation.current)setDetails({id:selected,files:[],chats:[],error:true});});return()=>{alive=false;};},[selected,active,refresh,busy]);
 const act=async(fn:()=>Promise<void>)=>{if(operation.current)return;operation.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{operation.current=false;setBusy(false);}};
 const pick=(id:string|null)=>{if(id===selected)setRefresh(v=>v+1);setSelected(id);setTab('Dashboard');setItem(null);setDetails(null);setSource(null);};
 const showSource=(id:string)=>act(async()=>{const d=await api(`/api/courses/source?id=${id}`);setSource(d.source);});
 const openFile=(id:string)=>setPreviewFileId(id);
 const updateCourse=useCallback((c:Course)=>{setCourses(old=>old.map(x=>x.id===c.id?c:x));setArchived(old=>old.map(x=>x.id===c.id?{...c,archived_at:x.archived_at}:x));},[]);
 const saveCourse=async(c:Course,d:CourseDraft)=>{const out=await api(`/api/courses/${c.id}`,{draft:d,version:c.updated_at},'PATCH');updateCourse(out.course);return out.course as Course;};
 const importSyllabus=(f:File)=>{if(operation.current)return;setImporting(true);void act(async()=>{const out=await uploadFile(f,userId);if(!('id'in out))throw new Error(out.error);setUploaded(out.id);await extract(out.id);});};
 async function extract(fileId:string){const out=await api('/api/courses/import',{fileId,...(revision?{courseId:revision.id,version:revision.updated_at}:{})});if(out.courseId){await load();pick(out.courseId);setImporting(false);return;}setDraft(revision?.course_data?mergeRevision(revision.course_data,out.draft):out.draft);setDraftFile(fileId);setEditing(null);setImporting(false);}
 async function confirm(){if(!draft)return;if(editing&&!draftFile){await saveCourse(editing,draft);}else if(draftFile){const out=await api('/api/courses/confirm',{fileId:draftFile,draft});await load();pick(out.courseId);}else{const out=await api('/api/courses',{draft});await load();pick(out.courseId);}closeReview();}
 const uploadMaterials=(list:File[])=>{if(!course||!list.length||operation.current)return;const courseId=course.id;void act(async()=>{
  const failures:string[]=[];setUploading(list.map(f=>f.name));
  try{for(let n=0;n<list.length;n++){
   const f=list[n];try{const out=await uploadFile(f,userId,courseId);if(!('id'in out)){failures.push(`${f.name}: ${out.error}`);}else{setDetails(old=>old?.id===courseId?{...old,files:[{id:out.id,name:out.name,status:out.status,kind:out.kind,page_count:out.pageCount,project_id:courseId},...old.files]}:old);}}catch{failures.push(`${f.name}: Upload failed. Please try again.`);}setUploading(list.slice(n+1).map(f=>f.name));
  }}finally{setUploading([]);}
  window.dispatchEvent(new CustomEvent('orbit:folders-changed',{detail:{filesFor:courseId}}));
  if(failures.length)setError(failures.join(' • '));
 });};
 const removeFile=(file:CourseFile)=>{if(!course||operation.current)return;if(file.id===course.syllabus_id){setError('This is the original syllabus. Use Syllabus → Upload revision to replace it while retaining reviewed evidence.');return;}if(!window.confirm(`Delete ${file.name} from this course? It will no longer be available to its chats.`))return;void act(async()=>{await api(`/api/files/${file.id}`,{},'DELETE');setDetails(old=>old?{...old,files:old.files.filter(f=>f.id!==file.id)}:old);window.dispatchEvent(new CustomEvent('orbit:folders-changed',{detail:{filesFor:file.project_id}}));});};
 // Permanent course delete. Rejects with a message for the confirmation dialog; on success the course leaves every list.
 const deleteCourse=async(c:Course)=>{
  if(operation.current)throw new Error('Another change is still saving, so the course was not deleted. Wait a moment, then try again.');
  operation.current=true;setBusy(true);
  try{
   let r:Response;
   try{r=await fetch(`/api/courses/${c.id}`,{method:'DELETE'});}
   catch{throw new Error(typeof navigator!=='undefined'&&!navigator.onLine?'You’re offline, so the course was not deleted. Reconnect, then try again.':'Orbit couldn’t be reached. Check your connection, then try again.');}
   if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(deleteErrors[d.error]??'The course was not deleted. Please try again.');}
   setCourses(old=>old.filter(x=>x.id!==c.id));setArchived(old=>old.filter(x=>x.id!==c.id));setSelected(null);setItem(null);setDetails(null);setSource(null);setTab('Dashboard');setError('');
   window.dispatchEvent(new CustomEvent('orbit:folders-changed',{detail:{deletedId:c.id}}));
  }finally{operation.current=false;setBusy(false);}
 };
 // Archive (true) or restore (false). Rejects with a message saying nothing changed; on success every list updates.
 const archiveCourse=async(c:Course,archive:boolean)=>{
  if(operation.current)throw new Error('Another change is still saving, so nothing changed. Wait a moment, then try again.');
  operation.current=true;setBusy(true);
  try{
   let r:Response;
   try{r=await fetch(`/api/courses/${c.id}/archive`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({archived:archive})});}
   catch{throw new Error(typeof navigator!=='undefined'&&!navigator.onLine?'You’re offline, so nothing changed. Reconnect, then try again.':'Orbit couldn’t be reached, so nothing changed. Check your connection, then try again.');}
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(archiveErrors[d.error]??'Nothing changed. Please try again.');
   const next={...c,archived_at:d.course?.archived_at??null};
   const byName=(a:Course,b:Course)=>a.name.localeCompare(b.name,undefined,{numeric:true});
   if(archive){
    setCourses(old=>old.filter(x=>x.id!==c.id));setArchived(old=>[next,...old.filter(x=>x.id!==c.id)]);
    setSelected(null);setItem(null);setDetails(null);setSource(null);setTab('Dashboard');
   }else{
    setArchived(old=>old.filter(x=>x.id!==c.id));setCourses(old=>[...old.filter(x=>x.id!==c.id),next].sort(byName));
   }
   setError('');
   // Nothing was deleted, so other views refetch their course lists rather than treating the course as gone.
   window.dispatchEvent(new CustomEvent('orbit:folders-changed',{detail:{coursesChanged:true}}));
  }finally{operation.current=false;setBusy(false);}
 };
 const currentItem=item?(course?.course_data?.items.find(i=>i.id===item.id)??null):null;
 return <div className="font-ui text-ink">
  <div inert={modalOpen}>
   {error&&!modalOpen&&<div className="hub-global-alert" role="alert"><span>{error}</span><button className={button} disabled={busy} onClick={()=>act(async()=>{await load();setDetails(null);setRefresh(v=>v+1);})}>Reload</button><button className={button} onClick={()=>setError('')}>Dismiss</button></div>}
   <CourseHub courses={courses} course={course} files={files} chats={chats} item={currentItem} tab={tab} ai={ai} loading={loading} detailLoading={Boolean(selected&&details?.id!==selected)} detailError={Boolean(details&&details.id===selected&&details.error)} busy={busy} active={active} userId={userId} uploading={uploading}
    onChatsChanged={()=>setRefresh(v=>v+1)} onPick={pick} onTab={t=>{setTab(t);setSource(null);}} onItem={setItem} onAi={setAi} onChat={onChat} onLaunch={onLaunch}
    onCreate={()=>{closeReview();setDraft(empty());}} onImport={c=>{closeReview();if(c)setRevision(c);setImporting(true);}}
    onEdit={c=>{closeReview();setEditing(c);setDraft(c.course_data??{...empty(),name:c.name});}} onUpload={uploadMaterials} onOpenFile={openFile} onRemoveFile={removeFile} onSource={showSource} onCourse={updateCourse} onDeleteCourse={deleteCourse} archived={archived} onArchiveCourse={archiveCourse}
    onRetryDetails={()=>{setDetails(null);setRefresh(v=>v+1);}}
    onStatus={(i,status)=>{if(!course?.course_data)return;void act(async()=>{await saveCourse(course,{...course.course_data!,items:course.course_data!.items.map(x=>x.id===i.id?{...x,status}:x)});});}} />
   {source&&!modalOpen&&<section className="hub-source-panel" aria-label="Source passage"><div className="hub-section-heading"><h2>Source passage {source.page?`· page ${source.page}`:''}</h2><button className={button} onClick={()=>setSource(null)}>Close source</button></div><p className="my-4 whitespace-pre-wrap text-sm">{source.content}</p><button className={button} onClick={()=>openFile(source.file_id)}>Open document ↗</button></section>}
  </div>
  <input hidden ref={syllabusInput} type="file" accept=".pdf,.docx,.txt,.md" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)importSyllabus(f);}}/>
 {(draft||importing)&&<div className="fixed inset-0 z-50 overflow-y-auto bg-surface-000/80 p-3 backdrop-blur-sm sm:p-8" ref={reviewRef} role="dialog" aria-modal="true" aria-label={draft?'Review course':'Upload syllabus'}><div className="model-menu mx-auto max-w-3xl rounded-3xl border border-line bg-surface-100 p-5 shadow-menu sm:p-8"><div className="flex items-start justify-between gap-3"><h2 className="text-2xl font-medium">{draft?(editing?'Edit course':'Review your course'):'Your semester, organized.'}</h2><button disabled={busy} className={button} onClick={()=>{closeReview();}}>Close</button></div>{error&&<p role="alert" className="my-4 text-sm">{error}</p>}{busy&&<p role="status" className="my-4 flex items-center gap-2.5 font-medium"><span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent"/><span className="orbit-shimmer">{draft?'Saving your course…':'Reading your syllabus and drafting your course…'}</span></p>}{!draft?<><p className="my-5 text-ink-muted">Upload a PDF (including scanned pages), DOCX, or TXT syllabus. PDFs can include up to 20 visual pages and be up to 20 MB. Orbit sends it to the configured extraction model once, using your allowance. Review names, dates, weights, and requirements before creating your course.</p><button disabled={busy} className={`${button} mb-4 w-full`} onClick={()=>{setImporting(false);setRevision(null);setDraft(empty());}}>Enter course manually instead</button><SyllabusDrop disabled={busy} onPick={()=>syllabusInput.current?.click()} onFile={importSyllabus}/>{uploaded&&<button disabled={busy} className={`${button} ml-2`} onClick={()=>act(()=>extract(uploaded))}>Retry extraction</button>}<p className="mt-4 text-xs text-ink-muted">Unconfirmed uploads remain in your account. Cancel and delete removes the uploaded file.</p>{uploaded&&<button disabled={busy} className={`${button} mt-3`} onClick={()=>act(async()=>{await api(`/api/files/${uploaded}`,{},'DELETE');setUploaded(null);setImporting(false);})}>Cancel and delete upload</button>}</>:<><p className="my-4 text-sm text-ink-muted">Check every extracted field. Blank dates remain unconfirmed. Dates are calendar dates; check requirements for the exact time and timezone.</p>{revision&&<div className="my-4 rounded-xl border border-line p-4 text-sm"><p className="font-medium">Proposed update to {revision.name}</p><p>Matching active tasks show proposed corrections below. Completed and unmatched existing tasks are kept. Nothing changes until you confirm.</p><details className="mt-3"><summary>Compare with current course</summary>{revision.course_data?.items.map((i,n)=><p key={n} className="mt-2">{i.title} · {due(i)} · {i.weight} · {i.status}<br/>{i.details}</p>)}</details></div>}<fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">{(['name','term','instructor','schedule','officeHours'] as const).map(k=><label key={k} className="text-sm capitalize">{k==='officeHours'?'Office hours':k}<input className={field} value={draft[k]} maxLength={k==='name'||k==='term'?80:k==='schedule'?500:300} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}</fieldset><h3 className="mt-8 text-lg font-medium">Assignments, exams & topics</h3>{draft.items.map((i,index)=><fieldset disabled={busy} key={index} className="mt-4 rounded-xl border border-line p-4"><legend className="px-2 text-sm">Item {index+1}</legend><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Title<input className={field} value={i.title} maxLength={160} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,title:e.target.value}:x)})}/></label><label className="text-sm">Type<select className={field} value={i.kind} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,kind:e.target.value as CourseItem['kind']}:x)})}><option value="assignment">Assignment</option><option value="exam">Exam</option><option value="topic">Weekly topic</option></select></label><label className="text-sm">Date {i.due?'':'· unconfirmed'}<input type="date" className={field} value={i.due??''} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,due:e.target.value||null}:x)})}/></label><label className="text-sm">Graded event<select className={field} value={i.eventType??''} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,eventType:e.target.value as CourseItem['eventType']}:x)})}><option value="">Use existing type</option>{['assignment','quiz','midterm','final','lab','project','presentation','other'].map(type=><option key={type} value={type}>{type}</option>)}</select></label><label className="text-sm">Weight<input className={field} maxLength={80} value={i.weight} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,weight:e.target.value}:x)})}/></label></div><label className="mt-3 block text-sm">Requirements / source time<textarea className={field} maxLength={2000} value={i.details} onChange={e=>setDraft({...draft,items:draft.items.map((x,n)=>n===index?{...x,details:e.target.value}:x)})}/></label><div className="mt-3 flex flex-wrap gap-2">{i.sourceId&&<button className={button} onClick={()=>showSource(i.sourceId!)}>Check source</button>}<button disabled={busy} className={button} onClick={()=>setDraft({...draft,items:draft.items.filter((_,n)=>n!==index)})}>Remove item</button></div></fieldset>)}{source&&<div className="my-4 rounded-xl border border-line p-4"><p className="text-sm font-medium">Source {source.page?`· page ${source.page}`:''}</p><p className="mt-2 whitespace-pre-wrap text-sm">{source.content}</p><button className={`${button} mt-3`} onClick={()=>openFile(source.file_id)}>Open document ↗</button></div>}<div className="mt-6 flex flex-wrap gap-3"><button className={button} disabled={draft.items.length>=80} onClick={()=>setDraft({...draft,items:[...draft.items,{title:'',kind:'assignment',due:null,weight:'',details:'',sourceId:null,status:'todo'}]})}>＋ Add item</button><button className={`${button} bg-brand text-on-brand`} disabled={busy||!draft.name.trim()} onClick={()=>act(confirm)}>{editing?'Save changes':revision?'Confirm reviewed update':'Confirm course'}</button></div></> }</div></div>}

 <DocumentPreview fileId={previewFileId} onClose={()=>setPreviewFileId(null)}/>
 </div>;
}
