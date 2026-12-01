"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { reportService } from "@/lib/reports";
import { requireUser } from "@/lib/session";
import { ReportError } from "./service";

const REPORT_LIMIT = { max: 20, windowMs: 3_600_000 };

export type ReportState = { error?: string; notice?: string };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function reportAction(
  _prev: ReportState,
  formData: FormData,
): Promise<ReportState> {
  const user = await requireUser();
  if (
    !(await consumeRateLimit(getDb(), `app:report:${user.id}`, REPORT_LIMIT))
  ) {
    return { error: "Too many reports. Try again later." };
  }
  try {
    await reportService.report(user.id, {
      target: field(formData, "target"),
      targetId: field(formData, "targetId"),
      reason: field(formData, "reason"),
      details: field(formData, "details"),
    });
  } catch (error) {
    if (error instanceof ReportError) return { error: error.message };
    throw error;
  }
  return { notice: "Thanks. A moderator will take a look." };
}

// Errors (not a moderator, already handled) only come from crafted or stale
// requests: the page never shows these buttons otherwise.
export async function resolveReportAction(formData: FormData) {
  const user = await requireUser();
  await reportService.resolve(
    user.id,
    field(formData, "reportId"),
    field(formData, "decision") === "remove" ? "remove" : "dismiss",
  );
  refresh();
}
