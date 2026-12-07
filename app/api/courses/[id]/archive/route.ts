import { dbError,isUuid,json,requireAppUser } from '@/lib/api';

// POST /api/courses/:id/archive { archived: boolean } archives or restores one owned course.
// Only archived_at changes (server time); the course's details, folders, files, chats and events are untouched.
// A separate route keeps the course draft PATCH and its optimistic updated_at version unaffected.
// Before migration 0029 the column is missing and dbError answers 503 db_setup without changing anything.
export async function POST(request:Request,ctx:RouteContext<'/api/courses/[id]/archive'>){
 const auth=await requireAppUser();if('error'in auth)return auth.error;const{id}=await ctx.params;if(!isUuid(id))return json({error:'not_found'},404);
 const body=await request.json().catch(()=>null);
 if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.archived!=='boolean')return json({error:'bad_request'},400);
 const {supabase,user}=auth;
 const current=await supabase.from('projects').select('id,archived_at').eq('id',id).eq('user_id',user.id).eq('is_folder',false).maybeSingle();
 if(current.error)return dbError(current.error,'load_failed');if(!current.data)return json({error:'not_found'},404);
 // Already in the requested state: keep the original archive time.
 if(Boolean(current.data.archived_at)===body.archived)return json({course:{id,archived_at:current.data.archived_at??null}});
 const {data,error}=await supabase.from('projects').update({archived_at:body.archived?new Date().toISOString():null}).eq('id',id).eq('user_id',user.id).eq('is_folder',false).select('id,archived_at').maybeSingle();
 if(error)return dbError(error,'save_failed');if(!data)return json({error:'not_found'},404);
 return json({course:{id,archived_at:data.archived_at??null}});
}
