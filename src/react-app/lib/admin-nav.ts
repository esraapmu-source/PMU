/** Daily studio work first. Warehouse, reports, and setup stay lower. */
export const ADMIN_NAV_GROUPS = [
	{
		key: "admin.navDaily",
		items: [
			{ to: "/admin", key: "admin.overview" },
			{ to: "/admin/calendar", key: "admin.calendar" },
			{ to: "/admin/appointments", key: "admin.appointments" },
			{ to: "/admin/follow-ups", key: "admin.followups" },
			{ to: "/admin/waitlist", key: "admin.waitlist" },
			{ to: "/admin/treatments", key: "admin.treatments" },
			{ to: "/admin/customers", key: "admin.customers" },
		],
	},
	{
		key: "admin.navWarehouse",
		items: [
			{ to: "/admin/services", key: "admin.services" },
			{ to: "/admin/recipes", key: "admin.recipes" },
			{ to: "/admin/inventory", key: "admin.inventory" },
		],
	},
	{
		key: "admin.navReports",
		items: [
			{ to: "/admin/finance", key: "admin.finance" },
			{ to: "/admin/reports", key: "admin.reports" },
		],
	},
	{
		key: "admin.navSetup",
		items: [
			{ to: "/admin/photos", key: "admin.photos" },
			{ to: "/admin/promotions", key: "admin.promotions" },
			{ to: "/admin/notifications", key: "admin.notifications" },
			{ to: "/admin/cms", key: "admin.cms" },
			{ to: "/admin/audit", key: "admin.audit" },
			{ to: "/admin/settings", key: "admin.settings" },
			{ to: "/admin/backup", key: "admin.backup" },
		],
	},
] as const;
