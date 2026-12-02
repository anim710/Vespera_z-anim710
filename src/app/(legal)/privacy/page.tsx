import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What Vespara stores about you, why, and how to export or delete it.",
};

// Keep in sync with what the code actually stores (src/db/schema.ts).
export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p>Last updated: December 2026</p>

      <h2>What we store</h2>
      <ul>
        <li>
          <b>Your account:</b> email address, display name, username, and
          optional bio and website. Passwords are stored only as an Argon2id
          hash, never in readable form. If you sign in with GitHub, Google,
          LinkedIn, Facebook or X, we store the link to that account (its tokens
          are encrypted).
        </li>
        <li>
          <b>What you write:</b> your posts (drafts and published) and their
          tags. Published posts, your name, username, bio and website are
          public.
        </li>
        <li>
          <b>Sign-in sessions:</b> a session record with your IP address and
          browser name, so you stay signed in and can be protected from misuse.
          Sessions end when you sign out or they expire.
        </li>
        <li>
          <b>Abuse protection:</b> short-lived counters keyed by IP address or
          account, used to limit repeated sign-in attempts and spam.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        We set one cookie: your sign-in session. It is strictly necessary for
        the site to work, so no consent banner is needed. We use no advertising
        or analytics cookies and no third-party trackers.
      </p>

      <h2>Who processes your data</h2>
      <p>
        The site is hosted on Vercel and its database runs on Neon (PostgreSQL).
        They process data only to run the service. We do not sell your data.
      </p>

      <h2>Your rights</h2>
      <p>
        You can download everything you wrote at any time and delete your
        account, which permanently removes your profile, posts and sessions.
        Both are in <Link href="/settings">Settings</Link>.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or requests:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
