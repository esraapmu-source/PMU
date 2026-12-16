import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAppLocale } from "@/hooks/use-app-locale";
import { RescheduleDetails } from "@/components/reschedule-details";
import { formatStudioWhen } from "@/lib/studio-time";

type AppointmentView = {
	publicRef: string;
	status: string;
	startsAt: string;
	endsAt: string;
	serviceNameAr: string;
	serviceNameEn: string;
	customerName: string;
	location: { labelEn: string; labelAr: string };
	reschedule: {
		previousStartsAt: string;
		nextStartsAt: string;
		reason: string;
	} | null;
};

export function ManageBookingPage() {
	const { t, i18n } = useTranslation();
	const locale = useAppLocale();
	const [params] = useSearchParams();
	const token = params.get("token") ?? "";
	const [startsAt, setStartsAt] = useState("");
	const [message, setMessage] = useState("");

	const statusQuery = useQuery({
		queryKey: ["booking-status", token],
		enabled: token.length >= 16,
		queryFn: async () => {
			const response = await fetch(`/api/public/booking/status?token=${encodeURIComponent(token)}`);
			const json = (await response.json()) as { appointment?: AppointmentView; error?: string };
			if (!response.ok) throw new Error(json.error ?? "not_found");
			return json.appointment!;
		},
		refetchInterval: 12_000,
	});

	const mutate = useMutation({
		mutationFn: async (action: "cancel" | "reschedule") => {
			const response = await fetch("/api/public/booking/manage", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ token, action, startsAt: startsAt || undefined }),
			});
			const json = (await response.json()) as { error?: string; status?: string };
			if (!response.ok) throw new Error(json.error ?? "failed");
			return json;
		},
		onSuccess: (json) => {
			setMessage(json.status ?? "ok");
			void statusQuery.refetch();
		},
		onError: (error) => setMessage(String(error)),
	});

	const view = statusQuery.data;

	return (
		<section className="mx-auto max-w-lg space-y-4">
			<h1 className="font-serif text-4xl">{t("manage.title")}</h1>
			<p className="text-deep-brown/75">{t("manage.body")}</p>
			{!token ? (
				<p className="text-sm">
					{t("manage.needPortal")}{" "}
					<Link className="underline" to="/my-booking">
						{t("nav.myBooking")}
					</Link>
				</p>
			) : null}
			{view ? (
				<div className="rounded-2xl border border-nude bg-white/60 p-4 text-sm space-y-2">
					<p className="font-serif text-2xl">{view.publicRef}</p>
					{view.reschedule ? <RescheduleDetails {...view.reschedule} /> : (
						<p>
							<span className="text-deep-brown/55">{t("portal.liveStatus")}: </span>
							{t(`portal.status.${view.status}`, { defaultValue: view.status })}
							{" · "}
							{formatStudioWhen(view.startsAt, i18n.language)}
						</p>
					)}
					<p>
						{locale === "ar" ? view.serviceNameAr : view.serviceNameEn}
					</p>
					<p>{locale === "ar" ? view.location.labelAr : view.location.labelEn}</p>
				</div>
			) : null}
			<input
				type="datetime-local"
				className="w-full rounded-xl border border-nude px-3 py-2"
				value={startsAt}
				onChange={(event) => setStartsAt(event.target.value)}
			/>
			<div className="flex gap-2">
				<Button type="button" onClick={() => mutate.mutate("reschedule")} disabled={!token}>
					{t("book.reschedule")}
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={() => mutate.mutate("cancel")}
					disabled={!token}
				>
					{t("book.cancel")}
				</Button>
			</div>
			{message ? <p>{message}</p> : null}
		</section>
	);
}
