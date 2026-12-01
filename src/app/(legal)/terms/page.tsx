import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The rules for writing and reading on Vespara.",
};

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <p>Last updated: December 2026</p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you write. By publishing on Vespara you let
        us store and display it on the site and in feeds (such as RSS) until you
        unpublish or delete it.
      </p>

      <h2>Acceptable use</h2>
      <ul>
        <li>No spam, scams, malware or misleading links.</li>
        <li>No harassment, hate or threats against people or groups.</li>
        <li>No content you don&apos;t have the right to share.</li>
        <li>No attempts to break, overload or abuse the service.</li>
      </ul>

      <h2>Moderation</h2>
      <p>
        Administrators may remove content or suspend accounts that break these
        rules. Suspended accounts cannot sign in.
      </p>

      <h2>No warranty</h2>
      <p>
        Vespara is provided as is, without guarantees of availability. Keep your
        own copy of important writing; you can export it from Settings.
      </p>

      <h2>Contact</h2>
      <p>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </>
  );
}
