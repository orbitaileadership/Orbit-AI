import { LandingPage } from "@/components/landing-page";
import { redirect } from "next/navigation";
import { getUserAccess } from "@/lib/auth/session";
import { isAnalyticsAdmin } from "@/lib/analytics/admin";
import { StudentApp } from "@/components/student-app";
import { singleAIChatsAvailable } from "@/config/orbit";

export default async function Home() {
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return <LandingPage/>;
  const result = await getUserAccess();
  if (!result) return <LandingPage/>;
  if (result.access === "waitlist") redirect("/waitlist");
  return <StudentApp email={result.user.email ?? ""} userId={result.user.id} isAdmin={isAnalyticsAdmin(result.user.email)}
    // #146 PR 10: the server decides whether the four separate chats exist; the browser only gets the answer.
    singleAI={singleAIChatsAvailable()} />;
}
