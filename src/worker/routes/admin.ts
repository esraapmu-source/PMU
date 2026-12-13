import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { requireOwner, type AuthVariables } from "../auth/middleware";
import { createHttpDb } from "../db/client";
import { serviceCategories, services } from "../db/schema";
import { readBinding } from "../bindings";
import { adminOpsRoutes } from "./admin-ops";

export const adminRoutes = new Hono<{
	Bindings: Env;
	Variables: AuthVariables;
}>()
	.all("/register", (c) =>
		c.json({ error: "admin_registration_disabled" }, 403),
	)
	.use("*", requireOwner)
	.get("/me", (c) => {
		const staff = c.get("staff");
		return c.json({
			id: staff.id,
			clerkUserId: staff.clerkUserId,
			role: staff.roleSlug,
			email: staff.email,
			isSystemOwner: staff.isSystemOwner,
		});
	})
	.get("/services", async (c) => {
		const databaseUrl = readBinding(c.env, "DATABASE_URL");
		if (!databaseUrl) {
			return c.json({ error: "database_not_configured" }, 503);
		}
		const db = createHttpDb(databaseUrl);
		const rows = await db
			.select({
				id: services.id,
				slug: services.slug,
				nameAr: services.nameAr,
				nameEn: services.nameEn,
				currentPricePiasters: services.currentPricePiasters,
				includedSessionCount: services.includedSessionCount,
				bookingEnabled: services.bookingEnabled,
				categorySlug: serviceCategories.slug,
			})
			.from(services)
			.innerJoin(
				serviceCategories,
				eq(services.categoryId, serviceCategories.id),
			);

		return c.json({ services: rows });
	})
	.route("/", adminOpsRoutes);
