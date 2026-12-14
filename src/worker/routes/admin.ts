import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { requireOwner, type AuthVariables } from "../auth/middleware";
import { serviceCategories, services } from "../db/schema";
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
		const db = c.get("db");
		const rows = await db
			.select({
				id: services.id,
				slug: services.slug,
				nameAr: services.nameAr,
				nameEn: services.nameEn,
				currentPricePiasters: services.currentPricePiasters,
				includedSessionCount: services.includedSessionCount,
				bookingEnabled: services.bookingEnabled,
				durationMinutes: services.durationMinutes,
				isListed: services.isListed,
				isActive: services.isActive,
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
