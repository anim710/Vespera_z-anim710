import { createUserService } from "@/features/users/service";
import { getDb } from "@/lib/db";

export const userService = createUserService({ db: getDb() });
