import { createReportService } from "@/features/reports/service";
import { getDb } from "@/lib/db";

export const reportService = createReportService({ db: getDb() });
