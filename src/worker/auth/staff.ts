import { eq } from "drizzle-orm";
import { readBinding } from "../bindings";
import type { AppDatabase } from "../db/client";
import { roles, users } from "../db/schema";
import { decideStaffAccess, type StaffRecord } from "./access";
import { loadClerkVerifiedEmail, type VerifiedIdentity } from "./identity";

export async function findStaffByClerkUserId(
	db: AppDatabase,
	clerkUserId: string,
): Promise<StaffRecord | null> {
	const rows = await db
		.select({
			id: users.id,
			clerkUserId: users.clerkUserId,
			isActive: users.isActive,
			isSystemOwner: users.isSystemOwner,
			email: users.email,
			roleSlug: roles.slug,
		})
		.from(users)
		.innerJoin(roles, eq(users.roleId, roles.id))
		.where(eq(users.clerkUserId, clerkUserId))
		.limit(1);

	const row = rows[0];
	if (!row) {
		return null;
	}
	if (row.roleSlug !== "owner" && row.roleSlug !== "staff") {
		return null;
	}
	return {
		id: row.id,
		clerkUserId: row.clerkUserId,
		roleSlug: row.roleSlug,
		isActive: row.isActive,
		isSystemOwner: row.isSystemOwner,
		email: row.email,
	};
}

export async function bootstrapOwner(
	env: Env,
	db: AppDatabase,
	identity: VerifiedIdentity,
): Promise<StaffRecord> {
	const ownerEmail = readBinding(env, "OWNER_EMAIL");
	if (!ownerEmail) {
		throw new Error("OWNER_EMAIL is not configured");
	}

	let email = identity.email;
	if (!email) {
		email = await loadClerkVerifiedEmail(env, identity.clerkUserId);
	}
	if (!email || email.toLowerCase() !== ownerEmail.toLowerCase()) {
		throw new Error("owner_email_mismatch");
	}

	const [ownerRole] = await db
		.select()
		.from(roles)
		.where(eq(roles.slug, "owner"))
		.limit(1);
	if (!ownerRole) {
		throw new Error("owner_role_missing");
	}

	const [inserted] = await db
		.insert(users)
		.values({
			clerkUserId: identity.clerkUserId,
			roleId: ownerRole.id,
			email: email.toLowerCase(),
			isSystemOwner: true,
			isActive: true,
		})
		.onConflictDoNothing()
		.returning();

	const staff =
		inserted != null
			? {
					id: inserted.id,
					clerkUserId: inserted.clerkUserId,
					roleSlug: "owner" as const,
					isActive: inserted.isActive,
					isSystemOwner: inserted.isSystemOwner,
					email: inserted.email,
				}
			: await findStaffByClerkUserId(db, identity.clerkUserId);

	if (!staff) {
		throw new Error("owner_bootstrap_failed");
	}
	return staff;
}

export async function authorizeOwner(
	env: Env,
	db: AppDatabase,
	identity: VerifiedIdentity | null,
): Promise<StaffRecord> {
	const existing = identity
		? await findStaffByClerkUserId(db, identity.clerkUserId)
		: null;
	const decision = decideStaffAccess({
		clerkUserId: identity?.clerkUserId,
		ownerClerkUserId: readBinding(env, "OWNER_CLERK_USER_ID"),
		existing,
	});

	if (decision.type === "unauthenticated") {
		const error = new Error("unauthenticated");
		error.name = "AuthError";
		throw error;
	}
	if (decision.type === "forbidden") {
		const error = new Error(decision.reason);
		error.name = "ForbiddenError";
		throw error;
	}
	if (decision.type === "allow") {
		return decision.staff;
	}

	try {
		return await bootstrapOwner(env, db, identity!);
	} catch (cause) {
		const error = new Error(
			cause instanceof Error && cause.message === "owner_email_mismatch"
				? "not_owner"
				: "bootstrap_failed",
		);
		error.name = "ForbiddenError";
		throw error;
	}
}
