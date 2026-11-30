import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/lib/db";

export async function GET() {
  // cacheComponents would otherwise prerender this at build and freeze the result.
  await connection();
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("health check: database unreachable", error);
    return Response.json(
      { status: "error", checks: { database: "unreachable" } },
      { status: 503 },
    );
  }
}
