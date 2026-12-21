import {validateDraft} from '@/lib/courses/parse';
import { dbError,json,requireAppUser } from '@/lib/api';
import { keepOwnedFolders } from '@/lib/courses/assignment-folders';
const COURSE_COLUMNS='id,name,instructions,course_data,syllabus_id,updated_at';
type DbErr={code?:string;message?:string}|null;
const missing=(error:DbErr,column:string)=>Boolean(error&&(error.code==='42703'||error.code==='PGRST204')&&error.message?.includes(column));
type CourseRow={course_data?:unknown;archived_at?:string|null};
// GET /api/courses lists the student's active courses (archived_at is null) in `courses`, and archived ones,
// newest archive first, in `archived`. Before migration 0029 every course is active and `archived` is empty.
export async function GET(){
 const auth=await requireAppUser();if('error'in auth)return auth.error;
 let archive=true,folder=true,data:CourseRow[]|null=null,error:DbErr=null;
 for(;;){
  let query=auth.supabase.from('projects').select(archive?`${COURSE_COLUMNS},archived_at`:COURSE_COLUMNS).eq('user_id',auth.user.id);
  if(folder)query=query.eq('is_folder',false);
  ({data,error}=await query.order('name') as unknown as {data:CourseRow[]|null;error:DbErr});
  // A main-branch deployment may arrive before a separately approved migration: without archived_at (0029) every
  // course is active; without is_folder (0018) there cannot yet be folder rows. Preserve existing courses either way.
  if(archive&&missing(error,'archived_at')){archive=false;continue;}
  if(folder&&error?.code==='42703'&&error.message?.includes('is_folder')){folder=false;continue;}
  break;
 }
 if(error)return dbError(error,'load_failed');
 // Older chat projects can predate is_folder; only reviewed/manual course metadata identifies a course.
 const all=(data??[]).filter(course=>Boolean(course.course_data));
 const archived=(c:CourseRow)=>archive&&Boolean(c.archived_at);
 return json({courses:all.filter(c=>!archived(c)),archived:all.filter(archived).sort((a,b)=>String(b.archived_at).localeCompare(String(a.archived_at)))});
}

export async function POST(request:Request){
 const auth=await requireAppUser();if('error'in auth)return auth.error;
 const body=await request.json().catch(()=>null);
 try{const draft=validateDraft(body?.draft,new Set());
 // A new course can't contain folders yet, so keepOwnedFolders with no course drops every folderId, as syllabus confirm
 // does for a new course (#145 COURSE-6). Links to the student's own section folders are kept by PATCH once they exist.
 const kept=await keepOwnedFolders(auth.supabase,auth.user.id,null,draft);kept.items=kept.items.map(i=>({...i,id:crypto.randomUUID()}));
 const {data,error}=await auth.supabase.from('projects').insert({user_id:auth.user.id,provider:null,name:kept.name,instructions:'',course_data:kept}).select('id').single();
 if(error)return dbError(error,'save_failed');return json({courseId:data.id});
 }catch{return json({error:'invalid_draft'},400);}
}
