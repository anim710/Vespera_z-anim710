import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  setFeaturedAction,
  setUserStatusAction,
} from "@/features/admin/actions";
import { AdminError } from "@/features/admin/service";
import { singleParam } from "@/features/posts/components/post-feed";
import { adminService } from "@/lib/admin";
import { formatDate } from "@/lib/format";
import { postService } from "@/lib/posts";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

async function AdminDashboard({
  searchParams,
}: Pick<PageProps<"/admin">, "searchParams">) {
  const me = await requireUser();
  // Non-admins get a plain 404: the page doesn't admit it exists.
  await adminService.requireAdmin(me.id).catch((error) => {
    if (error instanceof AdminError) notFound();
    throw error;
  });

  const search = singleParam((await searchParams).q) ?? "";
  const [people, latest, featured] = await Promise.all([
    adminService.listUsers(me.id, search),
    postService.listFeed({}),
    postService.listFeatured(),
  ]);
  const featuredIds = new Set(featured.map((p) => p.id));

  return (
    <div className="grid gap-10">
      <section className="grid gap-3" aria-labelledby="users-heading">
        <h2 id="users-heading" className="text-lg font-semibold">
          Users
        </h2>
        <form action="/admin" method="get" role="search" className="flex gap-2">
          <Input
            name="q"
            defaultValue={search}
            placeholder="Username or email starts with…"
            aria-label="Search users"
            className="max-w-xs"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-2">User</th>
                <th className="p-2">Email</th>
                <th className="p-2">Role</th>
                <th className="p-2">Status</th>
                <th className="p-2">Joined</th>
                <th className="p-2">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((person) => {
                const banned = person.status === "banned";
                const protectedUser =
                  person.id === me.id || person.role === "admin";
                return (
                  <tr key={person.id} className="border-t">
                    <td className="p-2">
                      <Link href={`/${person.username}`} className="underline">
                        @{person.username}
                      </Link>
                    </td>
                    <td className="p-2">{person.email}</td>
                    <td className="p-2">{person.role}</td>
                    <td className={banned ? "p-2 text-destructive" : "p-2"}>
                      {person.status}
                    </td>
                    <td className="p-2">{formatDate(person.createdAt)}</td>
                    <td className="p-2 text-right">
                      {!protectedUser && (
                        <form action={setUserStatusAction}>
                          <input
                            type="hidden"
                            name="userId"
                            value={person.id}
                          />
                          <input
                            type="hidden"
                            name="status"
                            value={banned ? "active" : "banned"}
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant={banned ? "outline" : "destructive"}
                          >
                            {banned ? "Unban" : "Ban"}
                          </Button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="posts-heading">
        <h2 id="posts-heading" className="text-lg font-semibold">
          Latest posts
        </h2>
        <ul className="divide-y rounded-lg border">
          {latest.posts.map((post) => {
            const isFeatured = featuredIds.has(post.id);
            return (
              <li key={post.id} className="flex items-center gap-3 p-3 text-sm">
                <Link
                  href={`/${post.author.username}/${post.slug}`}
                  className="min-w-0 flex-1 truncate underline"
                >
                  {post.title}
                </Link>
                <span className="text-muted-foreground">
                  @{post.author.username}
                </span>
                <form action={setFeaturedAction}>
                  <input type="hidden" name="postId" value={post.id} />
                  <input
                    type="hidden"
                    name="featured"
                    value={isFeatured ? "false" : "true"}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant={isFeatured ? "secondary" : "outline"}
                  >
                    {isFeatured ? "Unfeature" : "Feature"}
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <Suspense>
        <AdminDashboard searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
