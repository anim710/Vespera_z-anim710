import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { z } from "zod";
import {
  findPostStatus,
  findUserRoleStatus,
  listUsers,
  setPostFeatured,
  setRoleAdminByEmail,
  setUserStatus,
} from "./repository";

export type AdminErrorCode = "FORBIDDEN" | "NOT_FOUND" | "INVALID";

export class AdminError extends Error {
  constructor(
    readonly code: AdminErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

const idSchema = z.uuid();
const statusSchema = z.enum(["active", "banned"]);

export function createAdminService({ db }: { db: PostgresJsDatabase }) {
  /** The role is re-read from the database on every call, never trusted from a session. */
  async function requireAdmin(actorId: string) {
    const actor = idSchema.safeParse(actorId).success
      ? await findUserRoleStatus(db, actorId)
      : null;
    if (actor?.role !== "admin" || actor.status !== "active") {
      throw new AdminError("FORBIDDEN", "Admins only");
    }
  }

  function parseId(id: string) {
    if (!idSchema.safeParse(id).success) {
      throw new AdminError("NOT_FOUND", "Not found");
    }
    return id;
  }

  return {
    requireAdmin,

    async listUsers(actorId: string, search?: string) {
      await requireAdmin(actorId);
      return listUsers(db, search?.trim().slice(0, 100) || undefined);
    },

    async setStatus(actorId: string, targetId: string, status: string) {
      await requireAdmin(actorId);
      const parsedStatus = statusSchema.parse(status);
      const target = await findUserRoleStatus(db, parseId(targetId));
      if (!target) throw new AdminError("NOT_FOUND", "User not found");
      if (parsedStatus === "banned" && target.id === actorId) {
        throw new AdminError("INVALID", "You can't ban yourself");
      }
      if (parsedStatus === "banned" && target.role === "admin") {
        throw new AdminError(
          "INVALID",
          "Admins can't be banned; remove the role first",
        );
      }
      await setUserStatus(db, target.id, parsedStatus);
    },

    async setFeatured(actorId: string, postId: string, featured: boolean) {
      await requireAdmin(actorId);
      const post = await findPostStatus(db, parseId(postId));
      if (!post) throw new AdminError("NOT_FOUND", "Post not found");
      if (featured && post.status !== "published") {
        throw new AdminError("INVALID", "Only published posts can be featured");
      }
      await setPostFeatured(db, post.id, featured ? new Date() : null);
    },

    /** Operator-only (CLI): whoever runs it already has database access. */
    async grantAdmin(email: string) {
      if (!(await setRoleAdminByEmail(db, email.trim().toLowerCase()))) {
        throw new AdminError("NOT_FOUND", `No user with email ${email}`);
      }
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
