import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "../src/worker/health";

describe("GET /api/health", () => {
	it("returns a validated health payload from the Workers runtime", async () => {
		const response = await SELF.fetch("https://example.com/api/health");
		expect(response.status).toBe(200);
		const json: unknown = await response.json();
		const parsed = healthResponseSchema.parse(json);
		expect(parsed.ok).toBe(true);
		expect(parsed.runtime).toBe("cloudflare-workers");
		expect(parsed.service).toBe("esraa-pmu-studio");
		expect(parsed.timezone).toBe("Africa/Cairo");
		expect(parsed.currency).toBe("EGP");
		expect(parsed.emailEnabled).toBe(false);
		expect(parsed.integrations.email).toBe("disabled");
	});
});
