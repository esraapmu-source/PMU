import { describe, expect, it } from "vitest";
import { INITIAL_SERVICES } from "../src/shared/catalog";
import { REMOVAL_COLOR, serviceColor, serviceInk } from "../src/shared/service-colors";

describe("service colors", () => {
	it("gives removal services one shared color and other catalog services their own", () => {
		const removal = INITIAL_SERVICES.filter((service) => service.slug.startsWith("removal-"));
		const others = INITIAL_SERVICES.filter((service) => !service.slug.startsWith("removal-"));
		expect(removal.length).toBeGreaterThan(1);
		expect(new Set(removal.map((service) => serviceColor(service.slug))).size).toBe(1);
		expect(serviceColor("removal-light")).toBe(REMOVAL_COLOR);
		expect(serviceColor("removal-high", "#112233")).toBe(REMOVAL_COLOR);
		const colors = others.map((service) => serviceColor(service.slug));
		expect(new Set(colors).size).toBe(others.length);
	});

	it("keeps a stored color and falls back when the stored value is invalid", () => {
		expect(serviceColor("microblading", "#112233")).toBe("#112233");
		expect(serviceColor("microblading", "rose")).toBe("#8C4A3A");
		expect(serviceColor("lip-blush")).toBe("#A33B5C");
	});

	it("uses dark text on a light service color", () => {
		expect(serviceInk("#F4E4D7")).toBe("#3A2F2C");
		expect(serviceInk("#8C4A3A")).toBe("#ffffff");
	});
});
