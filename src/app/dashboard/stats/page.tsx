import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/session";
import { statsService } from "@/lib/stats";

export const metadata: Metadata = {
  title: "Your stats",
  robots: { index: false },
};

const number = new Intl.NumberFormat("en");

async function StatsTable() {
  const user = await requireUser();
  const rows = await statsService.listForAuthor(user.id);
  if (rows.length === 0) {
    return <p className="text-muted-foreground">No posts yet.</p>;
  }
  const total = (key: "views" | "reactions" | "comments") =>
    rows.reduce((sum, row) => sum + row[key], 0);

  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-3 gap-4">
        {(["views", "reactions", "comments"] as const).map((key) => (
          <div key={key} className="rounded-2xl border bg-card p-4">
            <dt className="text-sm capitalize text-muted-foreground">{key}</dt>
            <dd className="text-2xl font-semibold">
              {number.format(total(key))}
            </dd>
          </div>
        ))}
      </dl>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-2">Post</th>
              <th className="p-2 text-right">Views</th>
              <th className="p-2 text-right">Reactions</th>
              <th className="p-2 text-right">Comments</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="p-2">
                  {row.status === "published" ? (
                    <Link
                      href={`/${user.username}/${row.slug}`}
                      className="underline"
                    >
                      {row.title}
                    </Link>
                  ) : (
                    <span>
                      {row.title}{" "}
                      <span className="text-muted-foreground">(draft)</span>
                    </span>
                  )}
                </td>
                <td className="p-2 text-right">{number.format(row.views)}</td>
                <td className="p-2 text-right">
                  {number.format(row.reactions)}
                </td>
                <td className="p-2 text-right">
                  {number.format(row.comments)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Views count every page load, including bots and your own visits.
      </p>
    </div>
  );
}

export default function StatsPage() {
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <h1 className="text-4xl font-semibold">Your stats</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <StatsTable />
      </Suspense>
    </main>
  );
}
