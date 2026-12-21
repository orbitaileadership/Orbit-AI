"use client";

import { DEFAULT_THINKING_LEVEL, THINKING_LEVELS, type ThinkingLevel } from "@/config/thinking";
import { ArchivedChats } from "./archived-chats";
import { FolderBrowser } from "./folder-browser";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PROVIDERS, getModel, type ProviderId } from "@/config/models";
import { ORBIT } from "@/config/orbit";
import { THEMES } from "@/config/themes";
import { claimQuizSubmit, consumeQuizSubmit } from "@/lib/courses/quiz-launch";
import { ProviderLogo } from "@/components/provider-logo";
import { AppRail, AppSwitcher, OrbitGlyph } from "@/components/app-rail";
import { OrbitHero } from "@/components/orbit-hero";
import { SidebarSection } from "@/components/sidebar-section";
import { CourseChatTree, type TreeFolder } from "@/components/course-chat-tree";
import { OrbitVotePanel, OrbitAvailabilityNotice } from "@/components/orbit-vote-panel";
import { FileChip } from "@/components/file-chip";
import { DocumentPreview } from "@/components/document-preview";
import { fileNote, uploadFile, type UploadedFile } from "@/lib/files/upload-client";
import { Markdown } from "@/components/markdown";
import { SpeakButton } from "@/components/speak-button";
import { UsageShortcut } from "@/components/usage-meter";
import { hideRememberMarkers } from "@/lib/profile/personal";
import { STUDY_WIDGET_ERROR_TEXT } from "@/lib/courses/quiz-output";
import { isAdaptiveDetails, readOrbitDetails, type OrbitDetails } from "@/lib/orbit/details";
import { AdaptiveActivityPanel } from "@/components/orbit-activity";

type Message = { id: string; displayKey?: string; role: "user" | "assistant"; content: string; status?: string; model_id?: string; orbit_details?: OrbitDetails | null; attachments?: UploadedFile[] };
type Chat = { id: string; title: string; projectId: string | null; sectionFolderId?: string | null };
const PHASES: Record<string,string> = {preparing:"Preparing this turn…",planning:"Planning this request…",adaptive_summarizing:"Updating bounded conversation context…",adaptive_working:"Working on coordinated tasks…",adaptive_verifying:"Checking a selected task…",adaptive_escalating:"Reworking one deficient task…",adaptive_synthesizing:"Integrating the accepted work…",adaptive_answering:"Answering directly…",voting:"Checking availability and collecting votes…",voting_without_google:"Google is unavailable. Three AIs are voting without it…",retrying_google:"Google is temporarily unavailable. Retrying its vote once…",summarizing:"Updating conversation context…",collaborating:"A specialist is contributing…",answering:"The lead is answering…"};
const ERRORS: Record<string,string> = {
  section_unavailable:"This section was removed, so its saved chat can be read but cannot use section materials. Start a new chat in a current section.",
  orbit_thinking_unavailable:"The selected thinking level is unavailable for Orbit’s configured models. Contact the team.",
  orbit_not_enabled:"Orbit mode is in preview. The team needs to enable it before live use.",
  orbit_provider_unavailable:"A model needed for this Orbit turn is unavailable. Completed calls may still use allowance.",
  orbit_no_capable_model:"No available Orbit model supports this request and effort setting. Try again when the required models are available.",
  orbit_invalid_plan:"Orbit could not validate its plan. Completed calls may use allowance; retry manually if needed.",
  orbit_tasks_unavailable:"This plan needs coordinated tasks, which are not available in this preview. Completed calls may use allowance.",
  orbit_task_failed:"A required task could not be completed. Earlier calls may use allowance; reopen this chat before retrying manually.",
  orbit_task_insufficient:"There is not enough supplied information to complete a required task. Add the missing context before trying again; earlier calls may use allowance.",
  orbit_verification_invalid:"Orbit could not validate a required check. The turn remains incomplete; earlier calls may use allowance.",
  orbit_verification_unavailable:"A suitable model for a required check is unavailable. The turn remains incomplete; earlier calls may use allowance.",
  orbit_escalation_unavailable:"A suitable model for reworking the task is unavailable. The turn remains incomplete; earlier calls may use allowance.",
  orbit_redundant_plan:"Orbit proposed duplicate work and stopped before running it. Planning may use allowance; retry manually if needed.",
  orbit_google_unavailable:"Google could not join the vote (503). Completed calls may still use allowance.",
  orbit_call_timeout:"A model timed out before Orbit could complete the answer. Completed calls may still use allowance.",
  orbit_vote_failed:"Orbit’s vote could not be completed. No answer was generated. Completed routing calls may still use allowance.",
  attachment_unavailable:"An attached file is no longer available. Remove it and attach it again.",
  bad_request:"That message could not be sent. Check the attached files (up to 3) and try again.",
  orbit_busy:"Another Orbit turn is running on your account. Wait for it to finish.",
  orbit_call_failed:"A provider call failed. Any partial answer is saved. You can send a follow-up to try again.",
  orbit_incomplete_response:"The model did not finish. Any partial answer is saved; check it before using it.",
  budget:"Your remaining allowance could not cover the next step. Earlier routing or specialist calls may already have used allowance.",
  paused:"Orbit has been paused by the team.",trial_expired:"Your trial has ended.",fx_not_configured:"Usage billing needs configuration by the team.",
  rate_limited:"Please wait a minute before starting another turn.",context_too_large:"This request is too large for Orbit's context limit. Split it into smaller parts.",
  orbit_helper_limit:"This request exceeds Orbit's routing and collaboration allowance. Try a smaller task.",
  db_setup:"Orbit's database update has not been applied. Contact the team.",
  save_failed:"The answer could not be fully saved. Refresh to check your saved chat before continuing.",
  orbit_postsave_failed:"Your answer is complete and saved, but related chat, practice, memory or attachment updates could not all be confirmed. Reopen the chat to check before sending another request.",
  reserve_failed:"Orbit couldn't check your allowance right now. Your message was not sent; try again shortly.",
  load_failed:"Orbit couldn't load this chat right now. Your message was not sent; try again shortly.",
  not_found:"This Orbit chat is no longer available. Start a new chat or reopen it from the sidebar.",
  course_unavailable:"This course is no longer available. Choose a current course and try again.",
  quiz_start_required:"Open this saved quiz from the course workspace before sending its first message.",
  quiz_already_started:"This quiz already started. Reopen it from Saved quizzes to continue.",
  quiz_turn_pending:"The previous quiz answer is still finishing. Refresh this chat before continuing.",
  invalid_quiz:"This saved quiz needs to be recreated from the course workspace.",
  study_widget_invalid:"The model didn't create an interactive study set. Send the prepared retry request to try again; completed calls may use allowance.",
  not_signed_in:"Your sign-in expired. Sign in again, then reopen your saved chat.",
};

function orbitErrorText(code: unknown, phase: "start" | "finish") {
  if (phase === "finish" && code === "reserve_failed") return "Orbit could not reserve the next call. Your turn may already be saved, and completed calls may use allowance. Reopen the chat before retrying manually.";
  if (typeof code === "string" && ERRORS[code]) return ERRORS[code];
  const safeCode = typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? ` (${code})` : "";
  return phase === "start" ? `Orbit could not start this turn${safeCode}. Your message was not sent; try again.` : `Orbit could not finish this turn${safeCode}. Completed calls may still use allowance.`;
}

/** Routing selection is not proof of a completed answer or specialist contribution. */
export function LeadChip({ decision: raw, status, content }: { decision: OrbitDetails; status?: string; content: string }) {
  const [open, setOpen] = useState(false);
  const decision = readOrbitDetails(raw);
  if (!decision) return null;
  if (isAdaptiveDetails(decision)) {
    const answered = !decision.demo && decision.status === "complete" && status === "complete" && Boolean(hideRememberMarkers(content).trim());
    return <AdaptiveActivityPanel run={decision} answered={answered} messageStatus={status}/>;
  }
  const votes = decision.ballots.filter(b => b.nominee === decision.lead).length;
  const lead = getModel(decision.leadModelId)?.label;
  const answered = !decision.demo && status === "complete" && Boolean(hideRememberMarkers(content).trim());
  const attribution = decision.demo ? "Simulated lead" : answered ? "Answered by" : "Selected lead";
  return <div className="mb-3">
    <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
      className="inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-surface-100 py-1 pl-1 pr-3 text-left text-xs text-ink-muted transition hover:border-line-strong hover:text-ink">
      <span className="flex shrink-0 -space-x-1.5">
        {PROVIDERS.filter(p => !decision.unavailableProviders?.includes(p)).map(p => <span key={p} className={`grid h-6 w-6 place-items-center rounded-full border-2 border-surface-100 bg-surface-200 ${p === decision.lead ? "relative z-10 ring-2 ring-brand" : "opacity-60"}`}><ProviderLogo provider={p} size={13} /></span>)}
      </span>
      <span className="min-w-0 truncate">{attribution} <span className="font-medium text-ink">{THEMES[decision.lead].appName}</span>
        {decision.specialist ? <>{decision.demo ? " · simulated specialist selected: " : " · specialist selected: "}<span className="font-medium text-ink">{THEMES[decision.specialist].appName}</span></> : null} · {votes} of {decision.ballots.length} {decision.demo ? "simulated votes" : "votes"}{decision.tied ? " (tie-break)" : ""}</span>
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <OrbitAvailabilityNotice decision={decision} />
    {open && <div className="model-menu mt-2 rounded-2xl border border-line bg-surface-100 p-3 text-xs text-ink-muted">
      <ul className="grid gap-2 sm:grid-cols-2">{decision.ballots.map(b => <li key={b.voter} className="flex items-center gap-2">
        <ProviderLogo provider={b.voter} size={16} /><span className="text-ink">{THEMES[b.voter].appName}</span>
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <ProviderLogo provider={b.nominee} size={16} />{THEMES[b.nominee].appName}{b.collaborate ? " · wants a specialist" : ""}</li>)}</ul>
      <p className="mt-3 leading-5">{lead ? `Selected lead model: ${lead}. ` : ""}{`${decision.demo ? "Simulated lead votes" : "Lead votes"}: ${votes} of ${decision.ballots.length}. `}{decision.specialist ? `Specialist selected: ${THEMES[decision.specialist].appName}. ` : ""}{decision.thinkingLevel ? `Thinking level: ${decision.thinkingLevel}. ` : ""}{decision.tied ? "Tied vote: a stable tie-break selected the lead. " : ""}{decision.demo ? "Selections and votes are simulated; no provider answered this demo. " : !answered ? "Selection does not confirm a completed answer or specialist contribution. " : ""}No AI can vote for itself; a specialist is selected when three ask. The vote is a recommendation, not a guarantee of correctness.</p>
    </div>}
  </div>;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" aria-label="Copy" title="Copy" onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}
    className="grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-200 hover:text-ink">
    {done ? <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      : <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><rect x="5" y="5" width="8.5" height="8.5" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M10.5 3.2A1.8 1.8 0 0 0 8.8 2H4a2 2 0 0 0-2 2v4.8a1.8 1.8 0 0 0 1.2 1.7" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>}
  </button>;
}

const STARTERS = [
  { icon: "🧠", label: "Explain a concept", text: "Explain why confidence intervals are often misunderstood." },
  { icon: "✍️", label: "Critique my argument", text: "Help me plan and critique an argument for my essay: " },
  { icon: "🧮", label: "Check my working", text: "Check my working on this problem and point out mistakes: " },
  { icon: "🗓️", label: "Plan my week", text: "Using my course deadlines, help me plan this week." },
];
const greetingFor = (name: string) => { const h = new Date().getHours(); return `${h < 5 || h >= 18 ? "Good evening" : h < 12 ? "Good morning" : "Good afternoon"}${name ? `, ${name}` : ""}`; };

export function OrbitChat({ onSelectProvider, onCourses, courseLaunch, userId, account, onUsage, visible=true, dots, onActivity }: { userId: string; onUsage?: () => void; account?: (compact: boolean) => ReactNode; visible?: boolean; dots?: Partial<Record<ProviderId | "orbit", "running" | "done">>; onActivity?: (state: "running" | "done" | null) => void; onSelectProvider: (provider: ProviderId) => void; onCourses?:()=>void; courseLaunch?:(import("@/lib/courses/types").CourseLaunch & {key:number})|null }) {
  const [thinkingLevel,setThinkingLevel]=useState<ThinkingLevel | "auto">(DEFAULT_THINKING_LEVEL);
  const [archivesOpen,setArchivesOpen]=useState(false);
  const [archiveStatus,setArchiveStatus]=useState("");
  const [folderFilter,setFolderFilter]=useState<{id:string;name:string}|null>(null);
  const [courseGroups,setCourseGroups]=useState<{id:string;name:string}[]>([]);
  // Archived courses are hidden from the course tree; their chats stay in the plain chat list.
  const [archivedCourseIds,setArchivedCourseIds]=useState<Set<string>>(new Set());
  const [courseFolders,setCourseFolders]=useState<TreeFolder[]>([]);
  const [draftFolder,setDraftFolder]=useState<{id:string;name:string}|null>(null);
  const [quizReadyIds,setQuizReadyIds]=useState<Set<string>>(()=>new Set());
  const launchOwner=useRef({}), sendLock=useRef(false);
  const [quizLaunch,setQuizLaunch]=useState<typeof courseLaunch>(null);
  const appliedLaunch=useRef<typeof courseLaunch>(null);
  const cancelLaunch=()=>{consumeQuizSubmit(quizLaunch?.submitQuiz);};
  const [course,setCourse]=useState<{id:string;name:string}|null>(null);
  const [chats,setChats]=useState<Chat[]>([]), [active,setActive]=useState<string|null>(null);
  const [messages,setMessages]=useState<Message[]>([]), [input,setInput]=useState("");
  const [busy,setBusy]=useState(false), [loading,setLoading]=useState(false), [phase,setPhase]=useState(""), [error,setError]=useState("");
  const [decision,setDecision]=useState<OrbitDetails|null>(null), [dropped,setDropped]=useState(false), [sidebar,setSidebar]=useState(false);
  const [firstName,setFirstName]=useState("");
  const [files,setFiles]=useState<UploadedFile[]>([]), [uploading,setUploading]=useState(false), picker=useRef<HTMLInputElement>(null);
  const [previewFileId,setPreviewFileId]=useState<string|null>(null);
  useEffect(()=>{
    if(!files.some(f=>f.status==="queued"||f.status==="processing"))return;
    let alive=true;
    const refresh=async()=>{
      const updates=await Promise.all(files.filter(f=>f.status==="queued"||f.status==="processing").map(async f=>{
        try{const r=await fetch(`/api/files/${f.id}/preview`,{cache:"no-store"});const d=await r.json();return {id:f.id,status:d.indexStatus as UploadedFile["status"]|undefined};}
        catch{return {id:f.id,status:undefined};}
      }));
      if(alive)setFiles(current=>current.map(f=>{const next=updates.find(u=>u.id===f.id)?.status;return next&&next!==f.status?{...f,status:next}:f;}));
    };
    const timer=window.setInterval(()=>{void refresh();},5_000);
    return()=>{alive=false;window.clearInterval(timer);};
  },[files]);
  const controller=useRef<AbortController|null>(null), bottom=useRef<HTMLDivElement>(null), transcript=useRef<HTMLDivElement>(null), view=useRef(0);
  const refresh=useCallback(async()=>{
    const [list,groups,folders]=await Promise.all([fetch("/api/conversations?provider=orbit"),fetch("/api/courses"),fetch("/api/projects")]);
    if(groups.ok){const data=await groups.json();setCourseGroups(data.courses??[]);setArchivedCourseIds(new Set((data.archived??[]).map((c:{id:string})=>c.id)));}
    if(folders.ok)setCourseFolders((await folders.json()).projects??[]);
    if(list.ok) setChats((await list.json()).conversations??[]);
  },[]);
  useEffect(() => {
    const changed = (event: Event) => {
      const detail = (event as CustomEvent<{ deletedId?: string; coursesChanged?: boolean }>).detail;
      const id = detail?.deletedId;
      if (!id && !detail?.coursesChanged) return;
      setCourse(current => current?.id === id ? null : current);
      setFolderFilter(current => current?.id === id ? null : current);
      void refresh().catch(() => setError("Could not refresh Orbit chats."));
    };
    window.addEventListener('orbit:folders-changed', changed);
    return () => window.removeEventListener('orbit:folders-changed', changed);
  }, [refresh]);
  // Loads remote data; state updates happen after the fetch responses.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{refresh().catch(()=>setError("Could not load Orbit chats."));return()=>controller.current?.abort();},[refresh]);
  useEffect(()=>{
    // Live snapshots must not pull an inspected disclosure (or its keyboard focus) out of view.
    const area=transcript.current;
    if(area?.querySelector("details[data-orbit-activity][open]") ||
      (area?.contains(document.activeElement) && document.activeElement?.closest("[data-orbit-activity]")))return;
    bottom.current?.scrollIntoView({behavior:"smooth"});
  },[messages,phase]);
  // Orbit stays mounted while the student is elsewhere: report running (orange) / finished-unseen (blue) for the app rail.
  const seen=useRef(true);
  useEffect(()=>{
    if(busy){seen.current=visible;onActivity?.("running");return;}
    if(visible){seen.current=true;onActivity?.(null);}
    else if(!seen.current)onActivity?.("done");
  },[busy,visible,onActivity]);
  useEffect(()=>{fetch("/api/profile").then(r=>r.ok?r.json():null).then((j:{profile?:{display_name?:string}}|null)=>{if(j)setFirstName((j.profile?.display_name??"").trim().split(/\s+/)[0]??"");}).catch(()=>{});},[]);
  async function openChat(id:string,preserveInput=false) {
    if(!preserveInput)cancelLaunch();
    const token=++view.current;setFiles([]);setLoading(true);setSidebar(false);setError("");if(!preserveInput)setInput("");
    try {
      const res=await fetch(`/api/orbit?conversationId=${id}`);if(!res.ok)throw new Error();
      const data=await res.json();if(token!==view.current)return;
      setCourse(data.course??null);setActive(id);setMessages(data.messages.map((message:Message)=>({...message,orbit_details:readOrbitDetails(message.orbit_details)})));setDropped(data.olderMessages);setDecision(null);
      setQuizReadyIds(previous=>{const next=new Set(previous);if(data.quizStartReady)next.add(id);else next.delete(id);return next;});
      if(data.quizStartReady&&data.course?.id&&!preserveInput)void fetch(`/api/courses/${data.course.id}/quiz?conversationId=${id}`)
        .then(r=>r.ok?r.json():null).then(saved=>{if(saved?.prompt&&token===view.current)setInput(current=>current||saved.prompt);}).catch(()=>{});
    } catch {if(token===view.current){
      const failedLaunch=preserveInput&&courseLaunch?.conversationId===id&&courseLaunch.submitQuiz;
      consumeQuizSubmit(failedLaunch||undefined);
      if(failedLaunch)setInput("");
      setError(failedLaunch?"Could not open this quiz. Open it from Saved quizzes to try again.":"Could not open this chat. Try again.");
    }}
    finally{if(token===view.current)setLoading(false);}
  }
  const openChatRef=useRef(openChat);
  useEffect(()=>{openChatRef.current=openChat;});
  useEffect(()=>{
    if(!courseLaunch)return;
    if(appliedLaunch.current?.key===courseLaunch.key&&appliedLaunch.current.submitQuiz===courseLaunch.submitQuiz)return;
    appliedLaunch.current=courseLaunch;
    if(sendLock.current){consumeQuizSubmit(courseLaunch.submitQuiz);setError(orbitErrorText("orbit_busy","start"));return;}
    const auto=claimQuizSubmit(courseLaunch.submitQuiz,launchOwner.current);
    setQuizLaunch(auto?courseLaunch:null);
    setSidebar(false); // A course launch shows the chat, not the phone menu (#145 COURSE-9).
    // A deliberate workspace navigation opens a draft or saved course conversation.
    setCourse({id:courseLaunch.folder?.id??courseLaunch.course.id,name:courseLaunch.folder?.name??courseLaunch.course.name});
    setFolderFilter({id:courseLaunch.course.id,name:courseLaunch.course.name});
    setDraftFolder(courseLaunch.folder??null);
    setInput(courseLaunch.prompt+(courseLaunch.startQuiz?'':courseLaunch.item?`\n\nAssignment: ${courseLaunch.item.title}\nDue: ${courseLaunch.item.due??"unconfirmed"}\n${courseLaunch.item.details}`:""));
    if(courseLaunch.conversationId)setQuizReadyIds(previous=>{const next=new Set(previous);if(courseLaunch.startQuiz)next.add(courseLaunch.conversationId!);else next.delete(courseLaunch.conversationId!);return next;});
    if(courseLaunch.conversationId){void openChatRef.current(courseLaunch.conversationId,true);return;}
    view.current++;setActive(null);setMessages([]);setDecision(null);setDropped(false);setLoading(false);
  },[courseLaunch]);
  function newChat(){cancelLaunch();setFiles([]);setCourse(draftFolder??folderFilter);view.current++;setLoading(false);setActive(null);setMessages([]);setDecision(null);setDropped(false);setError("");setSidebar(false);}
  async function archiveChat() {
    if(!active||busy||loading)return;
    setLoading(true);
    try{
      const res=await fetch(`/api/conversations/${active}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({archived:true})});
      if(!res.ok)throw new Error();
      newChat();await refresh();setArchiveStatus("Chat archived. You can restore it anytime from Archived chats.");
    }catch{setError("Could not archive this chat. Try again.");}
    finally{setLoading(false);}
  }
  async function deleteChat() {
    if(!active||!window.confirm("Delete this Orbit conversation and its saved history?"))return;
    setLoading(true);
    try{const res=await fetch(`/api/conversations/${active}`,{method:"DELETE"});if(!res.ok)throw new Error();
      try{for(const key of Object.keys(localStorage))if(key.startsWith(`orbit.quiz.v1.${userId}:${active}:`)||key.startsWith(`orbit.study.v1.${userId}:${active}:`))localStorage.removeItem(key);}catch{ /* Browser storage may be unavailable. */ }
      newChat();await refresh();}
    catch{setError("Could not delete this chat. Try again.");}finally{setLoading(false);}
  }
  async function attach(list:FileList|null){
    if(!list?.length)return;setError("");setUploading(true);
    const room=ORBIT.maxAttachments-files.length;
    if(list.length>room)setError(`Orbit accepts up to ${ORBIT.maxAttachments} text documents per message.`);
    try{for(const file of Array.from(list).slice(0,Math.max(0,room))){
      const up=await uploadFile(file,userId);
      if(!("id" in up)){setError(up.error);continue;}
      if(up.kind!=="document"||up.status==="failed"){setError("Orbit can read indexed text documents. Images and scanned files work in the single-AI chats.");continue;}
      setFiles(prev=>[...prev,up]);
    }}finally{setUploading(false);if(picker.current)picker.current.value="";}
  }
  async function send() {
    const content=input.trim();if(!content||busy||loading||sendLock.current)return;
    if(files.some(f=>f.status==="queued"||f.status==="processing")){setError("A file is still being indexed. Wait until it is ready before sending it to Orbit.");return;}
    consumeQuizSubmit(quizLaunch?.submitQuiz);sendLock.current=true;
    const attachmentIds=files.map(f=>f.id),sentFiles=files;
    setBusy(true);setError("");setInput("");setFiles([]);setDecision(null);setPhase("preparing");
    const userId=crypto.randomUUID(),localReply=crypto.randomUUID();let terminal=false,completed=false,accepted=false,serverReply:string|undefined;
    setMessages(prev=>[...prev,{id:userId,role:"user",content,attachments:sentFiles},{id:localReply,displayKey:localReply,role:"assistant",content:"",status:"streaming"}]);
    const abort=new AbortController();controller.current=abort;
    const patch=(change:Partial<Message>)=>setMessages(prev=>prev.map(m=>m.id===localReply||m.id===serverReply?{...m,...change}:m));
    const firstQuizTurn=Boolean(active&&quizReadyIds.has(active));
    try {
      const res=await fetch("/api/orbit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({content,...(thinkingLevel==="auto"?{}:{thinkingLevel}),startQuiz:firstQuizTurn,...(attachmentIds.length?{attachmentIds}:{}),...(active?{conversationId:active}:{projectId:course?.id})}),signal:abort.signal});
      if(!res.ok){const d=await res.json().catch(()=>({}));throw new Error(orbitErrorText(d.error,"start"));}
      if(!res.body)throw new Error("The response connection could not be opened.");
      const reader=res.body.getReader(),decoder=new TextDecoder();let buffer="",text="";
      const event=(line:string)=>{
        const ev=JSON.parse(line);
        if(ev.t==="meta"){accepted=true;setActive(ev.conversationId);setDropped(ev.dropped);if(ev.path==="adaptive")setPhase("planning");}
        else if(ev.t==="stage")setPhase(ev.stage);
        else if(ev.t==="decision"){const details=readOrbitDetails(ev.decision);setDecision(details);patch({orbit_details:details});}
        else if(ev.t==="adaptive_run"){const details=readOrbitDetails(ev.run);if(details&&isAdaptiveDetails(details)){setDecision(details);patch({orbit_details:details});}}
        else if(ev.t==="reply"){serverReply=ev.replyId;patch({id:ev.replyId,model_id:ev.modelId});}
        else if(ev.t==="delta"){text+=ev.v;patch({content:text});}
        else if(ev.t==="done"){terminal=true;completed=true;patch({content:ev.content,status:"complete"});if(ev.warning)setError(orbitErrorText(ev.warning,"finish"));}
        else if(ev.t==="error"){terminal=true;patch({status:ev.code==="study_widget_invalid"?"error":"partial",...(ev.code==="study_widget_invalid"?{content:STUDY_WIDGET_ERROR_TEXT}:{})});if(ev.code==="study_widget_invalid")setInput("Regenerate the interactive study set.");setFiles(sentFiles);setError(orbitErrorText(ev.code,"finish"));}
      };
      while(true){const {value,done}=await reader.read();if(done){buffer+=decoder.decode();break;}buffer+=decoder.decode(value,{stream:true});const lines=buffer.split("\n");buffer=lines.pop()??"";for(const line of lines)if(line.trim())event(line);}
      if(buffer.trim())event(buffer);
      if(!terminal)throw new Error("The connection ended before Orbit finished. Refresh to check the saved answer before continuing.");
    } catch(e) {
      if(!accepted){setMessages(prev=>prev.filter(m=>m.id!==userId&&m.id!==localReply));setInput(content);setFiles(sentFiles);}
      else if(!completed){patch({status:"partial"});setFiles(sentFiles);}
      setError(completed?"Your answer is complete and saved. The connection closed afterward; reopen the chat to check any other updates.":abort.signal.aborted?"Stopped locally. A dispatched answer may still finish and use allowance. Reopen the chat to check the saved result.":(e as Error).message);
    }
    finally{
      if(firstQuizTurn&&active){const checked=await fetch(`/api/orbit?conversationId=${active}`).catch(()=>null);if(checked?.ok){const status=await checked.json().catch(()=>null);setQuizReadyIds(previous=>{const next=new Set(previous);if(status?.quizStartReady)next.add(active);else next.delete(active);return next;});}}
      controller.current=null;sendLock.current=false;setBusy(false);setPhase("");await refresh().catch(()=>{});
    }
  }
  const sendRef=useRef(send);
  useEffect(()=>{sendRef.current=send;});
  useEffect(()=>{
    if(!quizLaunch?.submitQuiz||quizLaunch.submitQuiz.consumed)return;
    if(courseLaunch!==quizLaunch||!visible||busy||uploading||files.length){consumeQuizSubmit(quizLaunch.submitQuiz);return;}
    if(loading||active!==quizLaunch.conversationId)return;
    if(!active||!quizReadyIds.has(active)||input!==quizLaunch.prompt){consumeQuizSubmit(quizLaunch.submitQuiz);return;}
    consumeQuizSubmit(quizLaunch.submitQuiz);
    void sendRef.current();
  },[quizLaunch,courseLaunch,visible,busy,uploading,files,loading,active,quizReadyIds,input]);
  const empty=!messages.length&&!loading;
  const openFolder=(folder:{id:string;name:string;parent_course_id?:string|null})=>{cancelLaunch();view.current++;setSidebar(false);setLoading(false);setError("");setFolderFilter({id:folder.parent_course_id??folder.id,name:courseGroups.find(c=>c.id===folder.parent_course_id)?.name??folder.name});setCourse({id:folder.id,name:folder.name});setDraftFolder(folder.parent_course_id?{id:folder.id,name:folder.name}:null);setActive(null);setMessages([]);setInput("");setDecision(null);setDropped(false);setFiles([]);};
  const folderIcon=<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden className="shrink-0"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.5 1.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>;
  const composer=(
    <form onSubmit={e=>{e.preventDefault();void send();}} className="w-full">
      {course&&<div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 px-2 text-xs text-ink-muted">{folderIcon}<span className="font-medium text-ink">{course.name}</span><span>· selected course text goes to this turn’s participating models</span></div>}
      <div className="orbit-composer chat-column relative mx-auto max-w-3xl rounded-[28px] border border-line bg-surface-100 p-2.5 pl-4 shadow-composer transition focus-within:border-line-strong">
        {(files.length>0||uploading)&&<div className="mb-2 flex flex-wrap gap-2 pt-1">
          {files.map(f=><FileChip key={f.id} name={f.name} kind={f.kind} state={f.status} detail={[fileNote(f),"selected excerpts go to participating models"].filter(Boolean).join(" · ")} onOpen={()=>setPreviewFileId(f.id)} onRemove={busy?undefined:()=>setFiles(prev=>prev.filter(x=>x.id!==f.id))}/>)}
          {uploading&&<FileChip name="Uploading" state="uploading"/>}
        </div>}
        <textarea aria-label="Message Orbit" placeholder={empty?"Ask Orbit anything":"Reply to Orbit…"} maxLength={24000} rows={empty?2:1} value={input} disabled={busy||loading}
          onChange={e=>setInput(e.target.value)} onInput={e=>{const t=e.currentTarget;t.style.height="auto";t.style.height=`${Math.min(t.scrollHeight,200)}px`;}}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}
          className="max-h-52 w-full resize-none bg-transparent py-1.5 text-base text-ink outline-none placeholder:text-ink-subtle disabled:opacity-60"/>
        <div className="mt-1 flex items-center gap-1.5">
          <input ref={picker} type="file" multiple hidden onChange={e=>void attach(e.target.files)}/>
          <button type="button" aria-label="Attach documents" title={`Attach up to ${ORBIT.maxAttachments} text documents (selected excerpts go to participating models)`} disabled={busy||loading||uploading||files.length>=ORBIT.maxAttachments} onClick={()=>picker.current?.click()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-muted transition hover:bg-surface-200 hover:text-ink disabled:opacity-40">
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
          </button>
          <span title="Orbit may plan a direct answer, coordinate bounded tasks, or use legacy routing votes. The response shows this turn’s recorded path and actual answer model." className="hidden items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-ink-muted sm:flex">
            <span className="flex -space-x-1">{PROVIDERS.map(p=><span key={p} className="grid h-5 w-5 place-items-center rounded-full border border-surface-100 bg-surface-200"><ProviderLogo provider={p} size={11}/></span>)}</span>
            <span>Orbit routing · one answer</span>
          </span>
          <span className="flex-1"/>
          <label className="relative shrink-0" title="Thinking policy is explained below. Higher effort may take longer and use more allowance.">
            <span className="sr-only">Orbit thinking level</span>
            <select aria-label="Orbit thinking level" value={thinkingLevel} disabled={busy||loading} onChange={e=>setThinkingLevel(e.target.value as ThinkingLevel | "auto")} className="max-w-40 cursor-pointer rounded-full bg-transparent px-2 py-1.5 text-sm font-medium text-ink-muted outline-none transition hover:bg-surface-300 focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50">
              <option value="auto" className="bg-surface-100 text-ink">Auto thinking</option>
              {THINKING_LEVELS.map(level=><option key={level} value={level} className="bg-surface-100 text-ink">{level[0].toUpperCase()+level.slice(1)} thinking</option>)}
            </select>
          </label>
          {busy
            ? <button type="button" onClick={()=>controller.current?.abort()} aria-label="Stop" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-surface-000 transition hover:opacity-85"><span className="h-3 w-3 rounded-[3px] bg-current"/></button>
            : <button disabled={!input.trim()||loading||uploading} aria-label="Send" className="orbit-send grid h-9 w-9 shrink-0 place-items-center rounded-full text-white transition disabled:opacity-35">
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </button>}
        </div>
      </div>
      <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-ink-subtle">Orbit can make mistakes. Your message and selected context go to participating models. Planning, routing and answers use allowance.</p>
      <details className="mx-auto mt-1 max-w-3xl text-center text-xs text-ink-subtle">
        <summary className="cursor-pointer rounded-lg">Thinking policy</summary>
        <p className="px-2">Medium is the initial default. Auto lets adaptive Orbit choose supported proportional effort or provider defaults; legacy Orbit uses its lead model’s provider default. Explicit Low, Medium or High applies to adaptive work, checks, recovery and final answers; legacy applies it to the lead answer only. Planner, summary and other bounded helpers retain their configured policy. Unsupported explicit settings fail rather than being silently dropped. Higher effort may take longer and use more allowance. Saved activity shows the requested and actual settings for that turn.</p>
      </details>
    </form>
  );

  return <div className="flex h-dvh bg-surface-000 font-ui text-ink">
    {archivesOpen&&<ArchivedChats provider="orbit" onClose={()=>setArchivesOpen(false)} onRestored={()=>{void refresh().catch(()=>setError("Could not refresh chats. Reload to see your restored chat."));}}/>}
    <AppRail active="orbit" dots={dots} onOrbit={()=>{}} onProvider={onSelectProvider} account={account?.(true)}/>
    {sidebar&&<div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={()=>setSidebar(false)}/>}
    <aside className={`fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col bg-surface-100 transition-transform md:static md:translate-x-0 ${sidebar?"translate-x-0":"-translate-x-full"}`}>
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-5">
        <OrbitGlyph size={24}/><span className="text-[21px] font-semibold tracking-tight">Orbit</span>
        <span className="rounded-full border border-line px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-ink-subtle">Preview</span>
        <button onClick={()=>setSidebar(false)} className="ml-auto rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Close menu"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button>
      </div>
      <div className="px-3">
        <button onClick={newChat} disabled={busy} className="group/new flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50">
          <span aria-hidden className="orbit-send -ml-0.5 grid h-[22px] w-[22px] place-items-center rounded-full text-white transition-transform group-hover/new:rotate-90"><svg viewBox="0 0 16 16" width="12" height="12"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>
          New chat
        </button>
        <button disabled={busy||loading} onClick={()=>{setArchivesOpen(true);setSidebar(false);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] hover:bg-surface-200 disabled:opacity-50">Archived chats</button>
        {archiveStatus&&<p role="status" className="px-3 py-2 text-xs text-ink-muted">{archiveStatus}</p>}
        {/* Close the phone menu first, so a course launch returns to the chat, not to the open menu (#145 COURSE-9). */}
        <button onClick={()=>{setSidebar(false);onCourses?.();}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[16px] transition hover:bg-surface-200 disabled:opacity-50">
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden><path d="M3 5.5 10 3l7 2.5L10 8 3 5.5zM5.5 7v4.2c0 1.3 2 2.3 4.5 2.3s4.5-1 4.5-2.3V7M17 5.5V10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Courses
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <CourseChatTree storageKey="orbit-course-tree" courses={courseGroups} folders={courseFolders} chats={chats.filter(c=>!archivedCourseIds.has(c.projectId??''))} activeId={active} disabled={busy||loading}
          onCourse={openFolder} onSection={folder=>openFolder(folder)} onChat={chat=>{const parent=courseGroups.find(c=>c.id===chat.projectId);setFolderFilter(parent??null);const section=courseFolders.find(f=>f.id===chat.sectionFolderId);setDraftFolder(section?{id:section.id,name:section.name}:null);void openChat(chat.id);}} />
        <FolderBrowser userId={userId} standaloneOnly disabled={busy||loading} onOpen={openFolder}/>
        <SidebarSection storageKey="orbit-recents" title="Chats" actionVisible
          action={folderFilter?<button type="button" className="rounded-lg px-2 py-1 text-xs text-ink-muted transition hover:bg-surface-300 hover:text-ink" onClick={()=>{setFolderFilter(null);setDraftFolder(null);if(!active)setCourse(null);}}>Show all</button>:undefined}>
        <nav className="space-y-0.5" aria-label="Orbit chats">
          {chats.filter(c=>!courseGroups.some(g=>g.id===c.projectId)&&(!folderFilter||courseGroups.some(g=>g.id===folderFilter.id)||c.projectId===folderFilter.id)).map(c=><button key={c.id} onClick={()=>openChat(c.id)} disabled={busy||loading} aria-current={active===c.id?"page":undefined}
            className={`block w-full truncate rounded-xl px-3 py-2 text-left text-[16px] transition-colors ${active===c.id?"bg-surface-300 font-medium":"hover:bg-surface-200"}`}>{c.title||"Untitled"}</button>)}
          {!chats.length&&<p className="px-3 py-2 text-sm text-ink-subtle">Your Orbit chats appear here.</p>}
        </nav>
        </SidebarSection>
      </div>
      {onUsage && <div className="shrink-0 px-3 py-2">
        <UsageShortcut onClick={() => { setSidebar(false); onUsage(); }} />
      </div>}
      {account&&<div className="border-t border-line px-3 py-2 md:hidden">{account(false)}</div>}
    </aside>
    <main className="relative flex min-w-0 flex-1 flex-col">
      <header className="flex min-h-14 items-center gap-2 px-4 py-2.5">
        <button onClick={()=>setSidebar(true)} className="rounded-md p-1 text-ink-muted hover:text-ink md:hidden" aria-label="Open menu"><svg viewBox="0 0 16 16" width="18" height="18" aria-hidden><path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button>
        <span className="hidden items-center gap-2 text-lg sm:flex">Orbit <span className="text-ink-subtle">Up to 4 AIs</span></span>
        <div className="ml-auto flex items-center gap-1">
          {active&&<button disabled={busy||loading} onClick={archiveChat} aria-label="Archive chat" className="whitespace-nowrap rounded-full px-3 py-2 text-sm text-ink-muted hover:bg-surface-200 disabled:opacity-40">Archive<span className="hidden sm:inline"> chat</span></button>}
          {active&&<button disabled={busy||loading} onClick={deleteChat} aria-label="Delete chat" title="Delete chat" className="grid h-9 w-9 place-items-center rounded-full text-ink-muted hover:bg-surface-200 hover:text-danger disabled:opacity-40">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden><path d="M3 4h10M6.5 4V2.5h3V4M5 4l.6 9h4.8L11 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg></button>}
          <AppSwitcher active="orbit" dots={dots} onOrbit={()=>{}} onProvider={onSelectProvider}/>
        </div>
      </header>
      {empty ? <div className="flex flex-1 flex-col items-center justify-center-safe overflow-y-auto px-4 pb-[8vh] pt-2 *:shrink-0">
        <OrbitHero size={184}/>
        <h1 className="mt-6 text-center text-[30px] font-medium tracking-tight sm:text-[40px]"><span className="orbit-gradient-text">{greetingFor(firstName)}</span></h1>
        <p className="mb-7 mt-2 max-w-md text-center text-sm leading-6 text-ink-muted">Orbit selects models for your request. Ask anything, or bring in a course folder.</p>
        {composer}
        {!input.trim()&&<div className="no-scrollbar -mx-4 mt-5 flex min-w-0 max-w-[100vw] gap-2 self-stretch overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0">
          {STARTERS.map(st=><button key={st.label} type="button" onClick={()=>{setInput(st.text);requestAnimationFrame(()=>{const el=document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message Orbit"]');el?.focus();el?.setSelectionRange(st.text.length,st.text.length);});}}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line px-3.5 py-2 text-sm text-ink-muted transition hover:border-line-strong hover:bg-surface-100 hover:text-ink">
            <span aria-hidden className="text-[16px] leading-none">{st.icon}</span>{st.label}</button>)}
        </div>}
        {error&&<p role="alert" className="mt-5 w-full max-w-3xl rounded-xl border border-line-strong bg-surface-100 p-4 text-sm">{error}</p>}
      </div> : <>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div ref={transcript} className="chat-column chat-transcript mx-auto max-w-3xl px-4 py-6">
            {loading&&<p role="status" className="orbit-shimmer text-sm">Opening chat…</p>}
            {dropped&&<p className="mb-6 rounded-xl bg-surface-200 px-4 py-2.5 text-center text-xs text-ink-muted">Recent messages and any available summary are used. Older history may be left out or partly summarized. This view shows the latest {ORBIT.contextRows} saved messages.</p>}
            {messages.map((m,idx)=>m.role==="user"
              ? <div key={m.id} className="group msg-in mb-8 flex flex-col items-end gap-1"><div className="max-w-[85%] whitespace-pre-wrap rounded-3xl bg-surface-200 px-5 py-2.5 text-[16px] leading-7">{m.content}</div>{m.attachments?.length ? <div className="flex max-w-[85%] flex-wrap justify-end gap-2">{m.attachments.map(f=><FileChip key={f.id} name={f.name} kind={f.kind} state={f.status} detail={fileNote(f)} onOpen={()=>setPreviewFileId(f.id)}/>)}</div> : null}<div className="opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100"><CopyButton text={m.content}/></div></div>
              : <article key={m.displayKey??m.id} className="msg-in mb-8">
                {m.orbit_details&&<LeadChip decision={m.orbit_details} status={m.status} content={m.content}/>}
                {m.status==="error"&&m.content===STUDY_WIDGET_ERROR_TEXT
                  ? <div className="rounded-xl border border-warning/30 bg-surface-100 p-4 text-sm text-ink" role="alert">{STUDY_WIDGET_ERROR_TEXT} <button type="button" onClick={()=>setInput("Regenerate the interactive study set.")} className="font-semibold text-brand underline underline-offset-4">Prepare retry</button></div>
                  : m.status==="streaming"&&!m.content
                  ? <OrbitVotePanel phase={phase} decision={decision} message={PHASES[phase]??"Working…"}/>
                  : <div className={`text-[16px] leading-7 ${m.status==="streaming"?"md-streaming":""}`}><Markdown text={hideRememberMarkers(m.content)} final={m.status!=="streaming"} interaction={{storageScope:`${userId}:${active??"draft"}:${m.id}`}}/></div>}
                {m.status==="partial"&&<p className="mt-2 text-xs text-ink-subtle">[Incomplete answer]</p>}
                {m.status!=="streaming"&&m.content.trim()&&<div className="mt-1.5 -ml-1.5 flex items-center gap-0.5"><CopyButton text={hideRememberMarkers(m.content)}/><SpeakButton compact id={m.id} text={hideRememberMarkers(m.content)}/>{idx===messages.length-1&&m.model_id&&<span className="ml-1 text-xs text-ink-subtle">{getModel(m.model_id)?.label}</span>}</div>}
              </article>)}
            {error&&<p role="alert" className="mb-4 rounded-xl border border-line-strong bg-surface-100 p-4 text-sm">{error}</p>}
            <div ref={bottom}/>
          </div>
        </div>
        <div className="px-4 pb-3 pt-1">{composer}</div>
      </>}
    </main>
    <DocumentPreview fileId={previewFileId} onClose={()=>setPreviewFileId(null)}/>
  </div>;
}
