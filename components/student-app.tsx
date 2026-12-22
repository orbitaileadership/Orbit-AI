'use client';
import { useState } from 'react';
import { ChatApp } from '@/app/chat/chat-app';
import { CourseWorkspace } from './course-workspace';
import type { CourseLaunch } from '@/lib/courses/types';
import { launchFor } from '@/app/chat/single-ai';
/** singleAI (#146 PR 10, from app/page.tsx): whether the four separate chats are on. Defaults to on, as before. */
export function StudentApp({email,userId,isAdmin=false,singleAI=true}:{email:string;userId:string;isAdmin?:boolean;singleAI?:boolean}){
 const [courses,setCourses]=useState(false),[visited,setVisited]=useState(false),[launch,setLaunch]=useState<(CourseLaunch & {key:number})|null>(null);
 return <><div hidden={courses}><ChatApp singleAI={singleAI} isAdmin={isAdmin} email={email} userId={userId} onCourses={()=>{setLaunch(null);setVisited(true);setCourses(true);}} courseLaunch={launch}/></div>{visited&&<div hidden={!courses}><CourseWorkspace singleAI={singleAI} active={courses} userId={userId} onChat={()=>setCourses(false)} onLaunch={l=>{setLaunch({...launchFor(l,singleAI),key:Date.now()});setCourses(false);}}/></div>}</>;
}
