import type { Metadata } from "next";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { SocialSignIn } from "@/features/auth/components/social-sign-in";
import { socialProviderIds } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Create your account</h1>
      <SignUpForm />
      <SocialSignIn providers={socialProviderIds} />
    </>
  );
}
