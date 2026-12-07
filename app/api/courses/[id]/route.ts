import { dbError,isUuid,json,requireAppUser } from '@/lib/api';
import { validateDraft } from '@/lib/courses/parse';
import { keepOwnedFolders } from '@/lib/courses/assignment-folders';
import { courseEvidenceFiles,ownedCourseEvidenceFiles } from '@/lib/courses/evidence';
export async function GET(_:Request,ctx:RouteContext<'/api/courses/[id]'>){
 const auth=await requireAppUser();if('error'in auth)return auth.error;const{id}=await ctx.params;if(!isUuid(id))return json({error:'bad_request'},400);
 const {supabase,user}=auth;
 const course=await supabase.from('projects').select('id,syllabus_id,course_data').eq('id',id).eq('user_id',user.id).maybeSingle();
 if(course.error)return dbError(course.error,'load_failed');if(!course.data)return json({error:'not_found'},404);
 const folders=await supabase.from('projects').select('id').eq('parent_course_id',id).eq('user_id',user.id).eq('is_folder',true);
 if(folders.error)return dbError(folders.error,'load_failed');
 const chatProjects=[id,...(folders.data??[]).map(f=>f.id)];
 const [files,chats]=await Promise.all([supabase.from('files').select('id,name,status,project_id,kind,page_count').eq('project_id',id).eq('user_id',user.id).order('created_at',{ascending:false}),supabase.from('conversations').select('id,title,provider,project_id,orbit_mode').eq('archived',false).in('project_id',chatProjects).eq('user_id',user.id).order('updated_at',{ascending:false}).limit(100)]);
 if(files.error||chats.error)return dbError(files.error??chats.error,'load_failed');
 try{const evidence=await courseEvidenceFiles(supabase,user.id,course.data);return json({files:(files.data??[]).map(file=>({...file,retained_for_course:evidence.has(file.id)})),chats:chats.data});}
 catch{return json({error:'load_failed'},500);}
}
export async function PATCH(request:Request,ctx:RouteContext<'/api/courses/[id]'>){
 const auth=await requireAppUser();if('error'in auth)return auth.error;const{id}=await ctx.params;if(!isUuid(id))return json({error:'bad_request'},400);
 const body=await request.json().catch(()=>null);if(typeof body?.version!=='string')return json({error:'bad_request'},400);
 try{
  const incoming=validateDraft(body.draft);
  // An edit made from a screen loaded before the folder existed must not drop the link: carry existing links over.
  const current=await auth.supabase.from('projects').select('course_data').eq('id',id).eq('user_id',auth.user.id).maybeSingle();
  if(current.error)return dbError(current.error,'load_failed');
  const links=new Map(((current.data?.course_data as {items?:{id?:string;folderId?:string}[]}|null)?.items??[]).flatMap(i=>i.id&&i.folderId?[[i.id,i.folderId] as const]:[]));
  incoming.items=incoming.items.map(i=>!i.folderId&&i.id&&links.has(i.id)?{...i,folderId:links.get(i.id)}:i);
  const draft=await keepOwnedFolders(auth.supabase,auth.user.id,id,incoming);
  const ids=draft.items.flatMap(i=>i.sourceId?[i.sourceId]:[]);
  if(ids.length){const files=await auth.supabase.from('files').select('id').eq('project_id',id).eq('user_id',auth.user.id);if(files.error)return dbError(files.error,'load_failed');const chunks=await auth.supabase.from('file_chunks').select('id').in('file_id',(files.data??[]).map(f=>f.id)).eq('user_id',auth.user.id).in('id',ids);if(chunks.error)return dbError(chunks.error,'load_failed');validateDraft(body.draft,new Set([...(files.data??[]).map(f=>f.id),...(chunks.data??[]).map(c=>c.id)]));}
  draft.items=draft.items.map(i=>({...i,id:i.id??crypto.randomUUID()}));
  const {data,error}=await auth.supabase.from('projects').update({name:draft.name,course_data:draft,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',auth.user.id).eq('updated_at',body.version).select('id,name,instructions,course_data,syllabus_id,updated_at').maybeSingle();
  if(error)return dbError(error,'save_failed');if(!data)return json({error:'course_changed'},409);return json({course:data});
 }catch{return json({error:'invalid_draft'},400);}
}
// DELETE /api/courses/:id permanently deletes one owned course and its graded-section folders (folders linked from
// the course's own assignments). Other folders the student linked to the course are left alone and detached by the
// existing on delete set null on parent_course_id.
// Chats stay (on delete set null moves them out of the course); files are deleted, except chat attachments
// and files that are reviewed evidence for another course, which are kept and detached. Same safeguards as
// folder delete: complete inventory before any change, storage removed before rows.
export async function DELETE(_:Request,ctx:RouteContext<'/api/courses/[id]'>){
 const auth=await requireAppUser();if('error'in auth)return auth.error;const{id}=await ctx.params;if(!isUuid(id))return json({error:'not_found'},404);
 const {supabase,user}=auth;
 const course=await supabase.from('projects').select('id,course_data').eq('id',id).eq('user_id',user.id).eq('is_folder',false).maybeSingle();
 if(course.error)return dbError(course.error,'load_failed');if(!course.data)return json({error:'not_found'},404);
 const items=(course.data.course_data as {items?:{folderId?:unknown}[]}|null)?.items;
 const linked=[...new Set((Array.isArray(items)?items:[]).flatMap(i=>isUuid(i?.folderId)?[i.folderId]:[]))];
 let sectionIds:string[]=[];
 if(linked.length){
  const folders=await supabase.from('projects').select('id',{count:'exact'}).in('id',linked).eq('parent_course_id',id).eq('user_id',user.id).eq('is_folder',true);
  if(folders.error)return dbError(folders.error,'load_failed');
  if(folders.count!=null&&folders.count>(folders.data?.length??0))return json({error:'load_failed'},500);
  sectionIds=(folders.data??[]).map(f=>f.id as string);
 }
 const projectIds=[id,...sectionIds];
 const {data:files,error:filesError,count}=await supabase.from('files').select('id,storage_path,conversation_id',{count:'exact'}).in('project_id',projectIds).eq('user_id',user.id);
 if(filesError)return dbError(filesError,'load_failed');
 if(count!=null&&count>(files?.length??0))return json({error:'load_failed'},500);
 // Only other courses' evidence is retained; this course's own syllabus and evidence go with it.
 let evidence:Set<string>;
 try{evidence=files?.length?await ownedCourseEvidenceFiles(supabase,user.id,projectIds):new Set();}
 catch{return json({error:'load_failed'},500);}
 const keep=(files??[]).filter(f=>f.conversation_id||evidence.has(f.id));
 const drop=(files??[]).filter(f=>!f.conversation_id&&!evidence.has(f.id));
 if(keep.length){
  const detached=await supabase.from('files').update({project_id:null}).in('id',keep.map(f=>f.id as string)).eq('user_id',user.id);
  if(detached.error)return dbError(detached.error,'delete_failed');
 }
 if(drop.length){
  const removed=await supabase.storage.from('uploads').remove(drop.map(f=>f.storage_path as string));
  if(removed.error)return json({error:'delete_failed'},500);
  const rows=await supabase.from('files').delete().in('id',drop.map(f=>f.id as string)).eq('user_id',user.id);
  if(rows.error)return dbError(rows.error,'delete_failed');
 }
 if(sectionIds.length){
  const sections=await supabase.from('projects').delete().in('id',sectionIds).eq('parent_course_id',id).eq('user_id',user.id).eq('is_folder',true);
  if(sections.error)return dbError(sections.error,'delete_failed');
 }
 const {error}=await supabase.from('projects').delete().eq('id',id).eq('user_id',user.id).eq('is_folder',false);
 if(error)return dbError(error,'delete_failed');
 return json({ok:true});
}
