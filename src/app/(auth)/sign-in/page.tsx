import type { Metadata } from "next";
import { Suspense } from "react";
import { FormMessage } from "@/features/auth/components/field";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { socialSignInError } from "@/features/auth/providers";
import { socialProviderIds } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

async function SocialError({
  searchParams,
}: Pick<PageProps<"/sign-in">, "searchParams">) {
  // Better Auth redirects failed social sign-ins here with ?error=<code>.
  const { error } = await searchParams;
  if (typeof error !== "string") return null;
  return <FormMessage tone="error">{socialSignInError(error)}</FormMessage>;
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Sign in to Vespara</h1>
      <Suspense>
        <SocialError searchParams={props.searchParams} />
      </Suspense>
      <SignInForm providers={socialProviderIds} />
    </>
  );
}
