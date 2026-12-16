import { Hono } from "hono";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { writeAudit } from "../audit";
import { requireOwner, type AuthVariables } from "../auth/middleware";
import { auditLogs, serviceCategories, services } from "../db/schema";
import { adminOpsRoutes } from "./admin-ops";
import { serviceColor } from "../../shared/service-colors";

export const adminRoutes = new Hono<{
	Bindings: Env;
	Variables: AuthVariables;
}>()
	.all("/register", (c) =>
		c.json({ error: "admin_registration_disabled" }, 403),
	)
	.use("*", requireOwner)
	.get("/me", async (c) => {
		const staff = c.get("staff");
		const db = c.get("db");
		const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
		const [recent] = await db
			.select({ id: auditLogs.id })
			.from(auditLogs)
			.where(
				and(
					eq(auditLogs.actorUserId, staff.id),
					eq(auditLogs.action, "auth.login"),
					gte(auditLogs.createdAt, since),
				),
			)
			.limit(1);
		if (!recent) {
			await writeAudit(db, {
				actorUserId: staff.id,
				action: "auth.login",
				entityType: "user",
				entityId: staff.id,
				ip: c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? null,
				userAgent: c.req.header("user-agent") ?? null,
				requestId: c.req.header("cf-ray") ?? null,
			});
		}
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
				color: services.color,
				currentPricePiasters: services.currentPricePiasters,
				includedSessionCount: services.includedSessionCount,
				bookingEnabled: services.bookingEnabled,
				durationMinutes: services.durationMinutes,
				imageKey: services.imageKey,
				isListed: services.isListed,
				isActive: services.isActive,
				categorySlug: serviceCategories.slug,
			})
			.from(services)
			.innerJoin(
				serviceCategories,
				eq(services.categoryId, serviceCategories.id),
			);
		const categories = await db.select().from(serviceCategories);

		return c.json({
			services: rows.map((row) => ({ ...row, color: serviceColor(row.slug, row.color) })),
			categories,
		});
	})
	.post("/services", async (c) => {
		const body = z
			.object({
				nameAr: z.string().min(1).max(120),
				nameEn: z.string().min(1).max(120),
				categorySlug: z.string().min(1),
				priceEgp: z.number().positive(),
				bookingEnabled: z.boolean().default(true),
				imageKey: z.string().min(1).max(240).optional(),
				includedSessionCount: z.number().int().min(1).default(1),
			})
			.parse(await c.req.json());
		const db = c.get("db");
		const [category] = await db
			.select()
			.from(serviceCategories)
			.where(eq(serviceCategories.slug, body.categorySlug))
			.limit(1);
		if (!category) return c.json({ error: "category_not_found" }, 400);
		const base = body.nameEn
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-|-$/g, "")
			.slice(0, 40) || "service";
		const slug = `${base}-${crypto.randomUUID().slice(0, 4)}`;
		const [created] = await db
			.insert(services)
			.values({
				categoryId: category.id,
				slug,
				nameAr: body.nameAr,
				nameEn: body.nameEn,
				color: serviceColor(slug),
				currentPricePiasters: Math.round(body.priceEgp * 100),
				includedSessionCount: body.includedSessionCount,
				bookingEnabled: body.bookingEnabled,
				isActive: true,
				isListed: true,
				durationMinutes: 60,
				imageKey: body.imageKey ?? null,
			})
			.returning();
		await writeAudit(db, {
			actorUserId: c.get("staff").id,
			action: "service.create",
			entityType: "service",
			entityId: created.id,
			ip: c.req.header("cf-connecting-ip") ?? null,
			userAgent: c.req.header("user-agent") ?? null,
			requestId: c.req.header("cf-ray") ?? null,
		});
		return c.json({ service: created }, 201);
	})
	.route("/", adminOpsRoutes);
