import { createAdminService } from "@/features/admin/service";
import { getDb } from "@/lib/db";

export const adminService = createAdminService({ db: getDb() });
