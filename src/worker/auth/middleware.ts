import { createMiddleware } from "hono/factory";
import { readBinding } from "../bindings";
import {
	connectionStringFromEnv,
	withDb,
	type AppDatabase,
} from "../db/client";
import { authorizeOwner } from "./staff";
import { resolveVerifiedIdentity, testAuthEnabled } from "./identity";
import type { VerifiedIdentity } from "./identity";
import type { StaffRecord } from "./access";

export type AuthVariables = {
	identity: VerifiedIdentity;
	staff: StaffRecord;
	db: AppDatabase;
	databaseUrl: string;
};

export const requireOwner = createMiddleware<{
	Bindings: Env;
	Variables: AuthVariables;
}>(async (c, next) => {
	const identity = await resolveVerifiedIdentity(c.env, c.req.raw);
	if (!identity) {
		const clerkConfigured = Boolean(
			readBinding(c.env, "CLERK_SECRET_KEY") &&
				readBinding(c.env, "CLERK_PUBLISHABLE_KEY"),
		);
		if (!clerkConfigured && !testAuthEnabled(c.env)) {
			return c.json({ error: "clerk_not_configured" }, 503);
		}
		return c.json({ error: "unauthenticated" }, 401);
	}

	const databaseUrl = connectionStringFromEnv(c.env);
	if (!databaseUrl) {
		return c.json({ error: "database_not_configured" }, 503);
	}

	try {
		return await withDb(databaseUrl, async (db) => {
			const staff = await authorizeOwner(c.env, db, identity);
			c.set("identity", identity);
			c.set("staff", staff);
			c.set("db", db);
			c.set("databaseUrl", databaseUrl);
			await next();
		});
	} catch (error) {
		if (error instanceof Error && error.name === "AuthError") {
			return c.json({ error: "unauthenticated" }, 401);
		}
		if (error instanceof Error && error.name === "ForbiddenError") {
			return c.json({ error: "forbidden" }, 403);
		}
		return c.json({ error: "authorization_failed" }, 500);
	}
});
