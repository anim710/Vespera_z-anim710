import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "Set a new password" };

async function ResetPasswordContent({
  searchParams,
}: Pick<PageProps<"/reset-password">, "searchParams">) {
  const { token, error } = await searchParams;
  // Better Auth redirects here with ?error=INVALID_TOKEN for expired/used links.
  if (typeof token !== "string" || error) {
    return (
      <p className="text-sm text-muted-foreground">
        This reset link is invalid or has expired.{" "}
        <Link href="/forgot-password" className="underline">
          Request a new one
        </Link>
        .
      </p>
    );
  }
  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage(props: PageProps<"/reset-password">) {
  return (
    <>
      <h1 className="text-2xl font-semibold">Set a new password</h1>
      <Suspense>
        <ResetPasswordContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
