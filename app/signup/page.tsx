import { redirect } from "next/navigation";
import { getEligibleUser } from "@/lib/auth/session";
import { schoolEmailsOnly } from "@/lib/auth/eligibility";
import { AuthCard, TextLink } from "@/components/auth-ui";
import { RegistrationForm } from "./registration-form";

export default async function SignUpPage() {
  if (await getEligibleUser()) redirect("/");

  return (
    <AuthCard
      title="Get started with Orbit"
      subtitle="Pick your school, then create your account."
      footer={<>Already have an account? <TextLink href="/login">Sign in</TextLink></>}
    >
      {/* Read here on the server and passed down: the client form can't see SCHOOL_EMAILS_ONLY. */}
      <RegistrationForm schoolEmailsOnly={schoolEmailsOnly()} />
    </AuthCard>
  );
}
