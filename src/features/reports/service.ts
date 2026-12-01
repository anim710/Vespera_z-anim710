import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import { REPORT_REASONS } from "@/db/schema";
import {
  archivePost,
  closeReportsFor,
  findLiveCommentAuthor,
  findLivePostAuthor,
  findOpenReport,
  findUserRoleStatus,
  insertReport,
  listOpenReports,
  type ReportTarget,
  softDeleteComment,
} from "./repository";

const QUEUE_LIMIT = 100;

export type ReportErrorCode = "NOT_FOUND" | "INVALID" | "FORBIDDEN";

export class ReportError extends Error {
  constructor(
    readonly code: ReportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ReportError";
  }
}

const idSchema = z.uuid();

const reportInputSchema = z.strictObject({
  target: z.enum(["post", "comment"]),
  targetId: idSchema,
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(500).default(""),
});

const notFound = () => new ReportError("NOT_FOUND", "Not found");

export function createReportService({ db }: { db: PostgresJsDatabase }) {
  /** The role is re-read from the database on every call, never trusted from a session. */
  async function requireModerator(actorId: string) {
    const actor = idSchema.safeParse(actorId).success
      ? await findUserRoleStatus(db, actorId)
      : null;
    const canModerate = actor?.role === "moderator" || actor?.role === "admin";
    if (!canModerate || actor.status !== "active") {
      throw new ReportError("FORBIDDEN", "Moderators only");
    }
  }

  return {
    requireModerator,

    /** Only content readers can see now, never your own. Repeats are ignored. */
    async report(reporterId: string, input: unknown) {
      const parsed = reportInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ReportError("INVALID", "Pick a reason for the report");
      }
      const { target, targetId, reason, details } = parsed.data;
      const authorId =
        target === "post"
          ? await findLivePostAuthor(db, targetId)
          : await findLiveCommentAuthor(db, targetId);
      if (!authorId) throw notFound();
      if (authorId === reporterId) {
        throw new ReportError("INVALID", "You can't report your own writing");
      }
      await insertReport(db, {
        reporterId,
        reason,
        details,
        ...(target === "post" ? { postId: targetId } : { commentId: targetId }),
      });
    },

    async listOpen(moderatorId: string) {
      await requireModerator(moderatorId);
      return listOpenReports(db, QUEUE_LIMIT);
    },

    /** "remove" takes the content down: post archived, comment soft-deleted. */
    async resolve(
      moderatorId: string,
      reportId: string,
      decision: "remove" | "dismiss",
    ) {
      await requireModerator(moderatorId);
      if (!idSchema.safeParse(reportId).success) throw notFound();
      await db.transaction(async (tx) => {
        const report = await findOpenReport(tx, reportId);
        if (!report) throw notFound();
        const target: ReportTarget = report.postId
          ? { postId: report.postId }
          : { commentId: report.commentId ?? "" };
        if (decision === "remove") {
          if ("postId" in target) await archivePost(tx, target.postId);
          else await softDeleteComment(tx, target.commentId);
        }
        await closeReportsFor(
          tx,
          target,
          decision === "remove" ? "removed" : "dismissed",
          moderatorId,
        );
      });
    },
  };
}

export type ReportService = ReturnType<typeof createReportService>;
