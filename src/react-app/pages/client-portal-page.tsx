import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAppLocale } from "@/hooks/use-app-locale";
import { OWNER_LOGO_SRC } from "../../shared/gallery";
import { RescheduleDetails } from "@/components/reschedule-details";
import { normalizePhone, toEnglishDigits } from "../../shared/phone";
import { formatStudioWhen } from "@/lib/studio-time";

type AppointmentView = {
	publicRef: string;
	status: string;
	startsAt: string;
	endsAt: string;
	serviceNameAr: string;
	serviceNameEn: string;
	customerName: string;
	location: { cityEn: string; cityAr: string; labelEn: string; labelAr: string };
	reschedule: {
		previousStartsAt: string;
		nextStartsAt: string;
		reason: string;
	} | null;
};

function statusLabel(status: string, t: (key: string) => string) {
	const key = `portal.status.${status}`;
	const translated = t(key);
	return translated === key ? status : translated;
}

export function ClientPortalPage() {
	const { t, i18n } = useTranslation();
	const locale = useAppLocale();
	const [params] = useSearchParams();
	const [publicRef, setPublicRef] = useState(params.get("ref") ?? "");
	const [phone, setPhone] = useState("");
	const [appointment, setAppointment] = useState<AppointmentView | null>(null);
	const [error, setError] = useState("");
	const token = params.get("token") ?? "";

	const tokenQuery = useQuery({
		queryKey: ["booking-status", token],
		enabled: token.length >= 16,
		queryFn: async () => {
			const response = await fetch(`/api/public/booking/status?token=${encodeURIComponent(token)}`);
			const json = (await response.json()) as { appointment?: AppointmentView; error?: string };
			if (!response.ok) throw new Error(json.error ?? "not_found");
			return json.appointment!;
		},
		refetchInterval: 15_000,
	});

	const lookup = useMutation({
		mutationFn: async () => {
			const normalizedPhone = normalizePhone(phone);
			if (!normalizedPhone) throw new Error("phone_digits");
			const response = await fetch("/api/public/booking/lookup", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					publicRef: toEnglishDigits(publicRef).trim(),
					phone: normalizedPhone,
				}),
			});
			const json = (await response.json()) as { appointment?: AppointmentView; error?: string };
			if (!response.ok) throw new Error(json.error ?? "not_found");
			return json.appointment!;
		},
		onSuccess: (data) => {
			setAppointment(data);
			setError("");
		},
		onError: (err) => {
			setAppointment(null);
			setError(err instanceof Error && err.message === "phone_digits" ? t("book.phoneDigits") : t("portal.notFound"));
		},
	});

	const view = appointment ?? tokenQuery.data ?? null;

	return (
		<section className="mx-auto max-w-lg space-y-6">
			<div className="text-center">
				<img
					src={`${OWNER_LOGO_SRC}?v=3`}
					alt="Let's Glow"
					className="mx-auto h-20 w-auto object-contain mix-blend-multiply sm:h-24"
				/>
				<h1 className="mt-4 font-serif text-4xl">{t("portal.title")}</h1>
				<p className="mt-2 text-deep-brown/75">{t("portal.body")}</p>
			</div>

			{!token ? (
				<form
					className="space-y-3 rounded-2xl border border-nude bg-white/55 p-4"
					onSubmit={(e) => {
						e.preventDefault();
						if (publicRef.trim().length < 4) return;
						lookup.mutate();
					}}
				>
					<label className="block space-y-1 text-sm">
						<span className="text-deep-brown/70">{t("portal.reference")}</span>
						<input
							className="w-full rounded-xl border border-nude px-3 py-2"
							value={publicRef}
							onChange={(e) => {
								const value = toEnglishDigits(e.target.value).trim();
								if (/^es-/i.test(value)) {
									setPublicRef(value.toUpperCase());
									return;
								}
								setPublicRef(value.replace(/\D/g, "").slice(0, 4));
							}}
							inputMode="numeric"
							placeholder="4821"
							required
						/>
					</label>
					<label className="block space-y-1 text-sm">
						<span className="text-deep-brown/70">{t("book.phone")}</span>
						<input
							className="w-full rounded-xl border border-nude px-3 py-2"
							value={phone}
							onChange={(e) => setPhone(e.target.value)}
							required
						/>
					</label>
					<Button
						type="submit"
						className="w-full"
						disabled={lookup.isPending || publicRef.trim().length < 4}
					>
						{t("portal.check")}
					</Button>
					{error ? <p className="text-sm text-rose-brown">{error}</p> : null}
				</form>
			) : null}

			{tokenQuery.isError && token ? (
				<p className="text-sm text-rose-brown">{t("portal.notFound")}</p>
			) : null}

			{view ? (
				<div className="space-y-3 rounded-2xl border border-champagne/50 bg-white/70 p-5">
					<p className="text-[11px] uppercase tracking-[0.2em] text-rose-brown">
						{t("portal.liveStatus")}
					</p>
					{view.reschedule ? (
						<RescheduleDetails {...view.reschedule} />
					) : (
						<p className="font-serif text-3xl">{statusLabel(view.status, t)}</p>
					)}
					<dl className="space-y-2 text-sm">
						<div>
							<dt className="text-deep-brown/55">{t("portal.reference")}</dt>
							<dd className="font-medium">{view.publicRef}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">{t("portal.service")}</dt>
							<dd>{locale === "ar" ? view.serviceNameAr : view.serviceNameEn}</dd>
						</div>
						{view.reschedule ? null : (
							<div>
								<dt className="text-deep-brown/55">{t("portal.when")}</dt>
								<dd>{formatStudioWhen(view.startsAt, i18n.language)}</dd>
							</div>
						)}
						<div>
							<dt className="text-deep-brown/55">{t("portal.where")}</dt>
							<dd>{locale === "ar" ? view.location.labelAr : view.location.labelEn}</dd>
						</div>
						<div>
							<dt className="text-deep-brown/55">{t("book.name")}</dt>
							<dd>{view.customerName}</dd>
						</div>
					</dl>
					<p className="text-xs text-deep-brown/55">{t("portal.refreshHint")}</p>
					{token ? (
						<p className="text-sm">
							<a className="underline" href={`/booking/manage?token=${encodeURIComponent(token)}`}>
								{t("book.manage")}
							</a>
						</p>
					) : null}
				</div>
			) : null}
		</section>
	);
}
