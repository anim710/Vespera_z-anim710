import type { Metadata } from "next";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { githubEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Sign in to Vespara</h1>
      <SignInForm githubEnabled={githubEnabled} />
    </>
  );
}
