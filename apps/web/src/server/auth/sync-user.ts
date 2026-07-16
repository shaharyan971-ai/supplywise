import { auth } from "@clerk/nextjs/server";
import { db } from "../db";
import type { UserRole } from "@prisma/client";
import { logger } from "utils";

/**
 * Syncs Clerk user to our User model on first sign-in.
 * Uses organizationId from Clerk org metadata when available,
 * otherwise creates a personal organization for the user.
 */
export async function syncUserToDatabase(): Promise<{
  userId: string;
  organizationId: string;
  role: UserRole;
} | null> {
  const { userId, orgId, orgRole } = await auth();

  if (!userId) {
    return null;
  }

  try {
    return await syncUserToDatabaseInternal(userId, orgId ?? null, orgRole ?? null);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err }, "syncUserToDatabase failed");
    throw new Error(
      `User sync failed: ${message}. Check DATABASE_URL, run 'prisma db push' against production DB, and ensure Clerk keys are correct.`
    );
  }
}

async function syncUserToDatabaseInternal(
  userId: string,
  orgId: string | null,
  orgRole: string | null
): Promise<{ userId: string; organizationId: string; role: UserRole }> {
  // Get Clerk user for email
  const { clerkClient } = await import("@clerk/nextjs/server");
  const client = await clerkClient();
  const clerkUser = await client.users.getUser(userId);
  const email = clerkUser.emailAddresses[0]?.emailAddress ?? "unknown@example.com";

  // Map Clerk org role to our UserRole (OWNER when no org = personal workspace)

  let organizationId: string;

  let role: UserRole;

  if (orgId) {
    // User has Clerk organization - find or create our Organization
    role = mapClerkRoleToUserRole(orgRole ?? "member");
    const org = await db.organization.findFirst({
      where: { slug: orgId },
    });

    if (org) {
      organizationId = org.id;
    } else {
      // Create organization from Clerk org
      const clerkOrg = await client.organizations.getOrganization({
        organizationId: orgId,
      });
      const newOrg = await db.organization.create({
        data: {
          name: clerkOrg.name,
          slug: orgId,
        },
      });
      organizationId = newOrg.id;
    }
  } else {
    // No org - create personal organization for user (they are OWNER)
    role = "OWNER";
    const personalSlug = `user-${userId}`;
    const existing = await db.organization.findFirst({
      where: { slug: personalSlug },
    });

    if (existing) {
      organizationId = existing.id;
    } else {
      const newOrg = await db.organization.create({
        data: {
          name: "Personal",
          slug: personalSlug,
        },
      });
      organizationId = newOrg.id;
    }
  }

  // Upsert user (role was set above)
  await db.user.upsert({
    where: { clerkId: userId },
    create: {
      clerkId: userId,
      email,
      role,
      organizationId,
    },
    update: {
      email,
      role,
      organizationId,
    },
  });

  return { userId, organizationId, role };
}

function mapClerkRoleToUserRole(
  clerkRole: string
): "OWNER" | "ADMIN" | "MEMBER" | "VIEWER" {
  switch (clerkRole?.toLowerCase()) {
    case "admin":
    case "org:admin":
      return "ADMIN";
    case "member":
    case "org:member":
      return "MEMBER";
    case "viewer":
    case "org:viewer":
      return "VIEWER";
    case "org:owner":
      return "OWNER";
    default:
      return "MEMBER";
  }
}
