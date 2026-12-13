import { z } from "zod";

export const integrationStatusSchema = z.enum(["configured", "not_configured"]);

export const healthResponseSchema = z.object({
	ok: z.literal(true),
	service: z.string().min(1),
	time: z.string().min(1),
	timezone: z.string().min(1),
	currency: z.string().min(1),
	defaultLocale: z.string().min(1),
	runtime: z.literal("cloudflare-workers"),
	emailEnabled: z.boolean(),
	integrations: z.object({
		database: integrationStatusSchema,
		clerk: integrationStatusSchema,
		email: z.enum(["enabled", "disabled"]),
		r2: integrationStatusSchema.optional(),
	}),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
