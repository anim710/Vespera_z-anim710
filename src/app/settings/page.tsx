import type { Metadata } from "next";
import { Suspense } from "react";
import { AvatarUpload } from "@/features/users/components/avatar-upload";
import { DeleteAccountForm } from "@/features/users/components/delete-account-form";
import { ProfileForm } from "@/features/users/components/profile-form";
import { requireUser } from "@/lib/session";
import { userService } from "@/lib/users";

export const metadata: Metadata = { title: "Settings" };

async function Settings() {
  const user = await requireUser();
  const profile = await userService.getProfile(user.id);
  if (!profile) return null;

  return (
    <div className="grid gap-10">
      <section className="grid gap-4" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="text-lg font-semibold">
          Profile
        </h2>
        <AvatarUpload current={profile.image} />
        <ProfileForm
          profile={{
            name: profile.name,
            bio: profile.bio,
            website: profile.website,
          }}
        />
      </section>

      <section className="grid gap-2" aria-labelledby="data-heading">
        <h2 id="data-heading" className="text-lg font-semibold">
          Your data
        </h2>
        <p className="text-sm text-muted-foreground">
          Download your profile and all your posts (including drafts) as JSON.
        </p>
        <a
          href="/settings/export"
          download
          className="justify-self-start text-sm underline"
        >
          Download my data
        </a>
      </section>

      <section
        className="grid gap-4 rounded-2xl border border-destructive/40 bg-card p-4"
        aria-labelledby="danger-heading"
      >
        <h2
          id="danger-heading"
          className="text-lg font-semibold text-destructive"
        >
          Delete account
        </h2>
        <DeleteAccountForm username={profile.username} />
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <main className="mx-auto grid w-full max-w-2xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Settings</h1>
      <Suspense>
        <Settings />
      </Suspense>
    </main>
  );
}
