import { expect, test } from "@playwright/test";

test("public booking wizard is RTL-capable and mobile sized", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/book");
	await expect(page.locator("html")).toHaveAttribute("lang", /ar|en/);
	await expect(page.locator("body")).toContainText(/حجز|Booking|Book/i);
});

test("health endpoint stays public", async ({ request }) => {
	const response = await request.get("/api/health");
	expect(response.ok()).toBeTruthy();
	const json = await response.json();
	expect(json.ok).toBe(true);
	expect(json.integrations.email).toBe("disabled");
});
