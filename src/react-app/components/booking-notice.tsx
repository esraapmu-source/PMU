import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { adminJson } from "@/lib/admin-api";
import { Button } from "@/components/ui/button";
import { formatStudioDateTime } from "@/lib/studio-time";

type PendingBooking = {
	id: string;
	publicRef: string;
	customerName: string;
	startsAt: string;
	serviceNameEn: string;
	serviceNameAr: string;
};

export function BookingNotice() {
	const { t, i18n } = useTranslation();
	const { getToken } = useAuth();
	const seen = useRef<Set<string> | null>(null);
	const [notice, setNotice] = useState<PendingBooking | null>(null);
	const query = useQuery({
		queryKey: ["admin-booking-notice"],
		queryFn: () =>
			adminJson<{ appointments: PendingBooking[] }>(
				"/api/admin/appointments?status=pending_approval",
				getToken,
			),
		refetchInterval: 20000,
	});

	useEffect(() => {
		const rows = query.data?.appointments;
		if (!rows) return;
		if (!seen.current) {
			seen.current = new Set(rows.map((row) => row.id));
			return;
		}
		const fresh = rows.find((row) => !seen.current?.has(row.id));
		for (const row of rows) seen.current.add(row.id);
		if (fresh) setNotice(fresh);
	}, [query.data]);

	if (!notice) return null;
	const service = i18n.language === "ar" ? notice.serviceNameAr : notice.serviceNameEn;
	return (
		<div className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md rounded-2xl border border-rose-brown/30 bg-white p-4 shadow-lg md:inset-x-auto md:end-6">
			<p className="font-medium">{t("admin.newBookingTitle")}</p>
			<p className="mt-1 text-sm text-deep-brown/75">
				{t("admin.newBookingBody", {
					name: notice.customerName,
					service,
					when: formatStudioDateTime(notice.startsAt, i18n.language),
					ref: notice.publicRef,
				})}
			</p>
			<div className="mt-3 flex flex-wrap gap-2">
				<Link
					to={`/admin/appointments?status=pending_approval&id=${notice.id}`}
					className="rounded-full bg-deep-brown px-3 py-1.5 text-sm text-white"
					onClick={() => setNotice(null)}
				>
					{t("admin.openBooking")}
				</Link>
				<Button type="button" size="sm" variant="outline" onClick={() => setNotice(null)}>
					{t("admin.dismissNotice")}
				</Button>
			</div>
		</div>
	);
}
