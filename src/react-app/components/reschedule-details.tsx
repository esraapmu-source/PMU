import { useTranslation } from "react-i18next";
import { formatStudioWhen } from "@/lib/studio-time";

export function RescheduleDetails({
	previousStartsAt,
	nextStartsAt,
	reason,
}: {
	previousStartsAt: string;
	nextStartsAt: string;
	reason: string;
}) {
	const { t, i18n } = useTranslation();
	const when = (value: string) => formatStudioWhen(value, i18n.language);
	const reasonLabel = (() => {
		const known: Record<string, string> = {
			"Work load": "workLoad",
			"Client request": "clientRequest",
			"Studio capacity": "studioCapacity",
			"Late arrival / no-show policy": "lateArrival",
			"Health / aftercare": "health",
			"Payment issue": "payment",
			Other: "other",
		};
		const key = known[reason];
		return key ? t(`admin.reasons.${key}`) : reason;
	})();

	return (
		<div className="space-y-2">
			<p className="text-[11px] uppercase tracking-[0.18em] text-rose-brown">
				{t("portal.status.rescheduled")}
			</p>
			<p className="font-serif text-2xl">{when(nextStartsAt)}</p>
			<ul className="list-disc space-y-1 ps-5 text-sm">
				<li>
					{t("portal.originalAppointment")}: {when(previousStartsAt)}
				</li>
				<li>
					{t("portal.newAppointment")}: {when(nextStartsAt)}
				</li>
				<li>
					{t("portal.rescheduleReason")}: {reasonLabel}
				</li>
			</ul>
		</div>
	);
}
