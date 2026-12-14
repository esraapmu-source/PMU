import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAppLocale } from "@/hooks/use-app-locale";
import { serviceImageSrc } from "../../shared/service-images";
import { cn } from "@/lib/utils";

type Service = {
	id: string;
	slug: string;
	nameAr: string;
	nameEn: string;
	currentPricePiasters: number;
	durationMinutes: number | null;
};

type Slot = { startsAt: string; endsAt: string };

export function BookWizardPage() {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const [step, setStep] = useState(1);
	const [serviceId, setServiceId] = useState("");
	const [dateIso, setDateIso] = useState("");
	const [startsAt, setStartsAt] = useState("");
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [email, setEmail] = useState("");
	const [consentTreatment, setConsentTreatment] = useState(false);
	const [consentPolicy, setConsentPolicy] = useState(false);
	const [result, setResult] = useState<{ publicRef: string; manageToken: string } | null>(
		null,
	);

	const services = useQuery({
		queryKey: ["bookable-services"],
		queryFn: async () => {
			const response = await fetch("/api/public/booking/services");
			return (await response.json()) as { services: Service[] };
		},
	});

	const slots = useQuery({
		queryKey: ["slots", serviceId, dateIso],
		enabled: Boolean(serviceId && dateIso),
		queryFn: async () => {
			const response = await fetch(
				`/api/public/booking/slots?serviceId=${serviceId}&date=${dateIso}`,
			);
			return (await response.json()) as { slots: Slot[] };
		},
	});

	const selected = services.data?.services.find((service) => service.id === serviceId);

	const book = useMutation({
		mutationFn: async () => {
			const idempotencyKey = crypto.randomUUID();
			const response = await fetch("/api/public/booking", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					serviceId,
					startsAt,
					name,
					phone,
					email: email || undefined,
					locale,
					consentTreatment,
					consentPolicy,
					turnstileToken: "XXXX.DUMMY.TOKEN",
					idempotencyKey,
				}),
			});
			const json = (await response.json()) as {
				publicRef?: string;
				manageToken?: string;
				error?: string;
			};
			if (!response.ok) throw new Error(json.error ?? "booking_failed");
			return json as { publicRef: string; manageToken: string };
		},
		onSuccess: (value) => {
			setResult(value);
			setStep(6);
		},
	});

	const summary = useMemo(
		() => ({
			service: selected ? (locale === "en" ? selected.nameEn : selected.nameAr) : "",
			startsAt,
			name,
			phone,
		}),
		[selected, locale, startsAt, name, phone],
	);

	return (
		<section className="mx-auto max-w-2xl space-y-6">
			<h1 className="font-serif text-4xl">{t("book.title")}</h1>
			<ol className="flex flex-wrap gap-2 text-xs uppercase tracking-wide text-rose-brown">
				{[1, 2, 3, 4, 5, 6].map((value) => (
					<li key={value} className={value === step ? "font-semibold" : "opacity-50"}>
						{value}
					</li>
				))}
			</ol>

			{step === 1 ? (
				<ul className="grid gap-3">
					{(services.data?.services ?? []).map((service) => {
						const image = serviceImageSrc(service.slug);
						return (
							<li key={service.id}>
								<button
									type="button"
									className={cn(
										"flex w-full items-center gap-4 rounded-2xl border border-nude/70 bg-white/55 p-3 text-start transition hover:border-champagne/60",
										serviceId === service.id && "border-champagne ring-1 ring-champagne/40",
									)}
									onClick={() => {
										setServiceId(service.id);
										setStep(2);
									}}
								>
									{image ? (
										<img
											src={image}
											alt=""
											className="h-16 w-16 shrink-0 rounded-xl object-cover"
											loading="lazy"
										/>
									) : (
										<div className="h-16 w-16 shrink-0 rounded-xl bg-nude/40" />
									)}
									<span className="min-w-0">
										<p className="font-serif text-xl sm:text-2xl">
											{locale === "en" ? service.nameEn : service.nameAr}
										</p>
										<p className="text-sm text-deep-brown/65">
											{(service.currentPricePiasters / 100).toFixed(0)} {t("book.egp")}
										</p>
									</span>
								</button>
							</li>
						);
					})}
				</ul>
			) : null}

			{step === 2 ? (
				<div className="space-y-4">
					<label className="block text-sm">
						{t("book.date")}
						<input
							type="date"
							className="mt-2 w-full rounded-xl border border-nude bg-white px-3 py-2"
							value={dateIso}
							onChange={(event) => setDateIso(event.target.value)}
						/>
					</label>
					<Button type="button" onClick={() => setStep(3)} disabled={!dateIso}>
						{t("book.next")}
					</Button>
				</div>
			) : null}

			{step === 3 ? (
				<div className="space-y-3">
					{(slots.data?.slots ?? []).map((slot) => (
						<button
							type="button"
							key={slot.startsAt}
							className="w-full rounded-xl border border-nude px-4 py-3 text-start"
							onClick={() => {
								setStartsAt(slot.startsAt);
								setStep(4);
							}}
						>
							{new Date(slot.startsAt).toLocaleTimeString(locale === "en" ? "en-GB" : "ar-EG", {
								hour: "2-digit",
								minute: "2-digit",
							})}
						</button>
					))}
					{slots.data && slots.data.slots.length === 0 ? (
						<p>{t("book.noSlots")}</p>
					) : null}
				</div>
			) : null}

			{step === 4 ? (
				<form
					className="grid gap-3"
					onSubmit={(event) => {
						event.preventDefault();
						setStep(5);
					}}
				>
					<input
						required
						placeholder={t("book.name")}
						value={name}
						onChange={(event) => setName(event.target.value)}
						className="rounded-xl border border-nude px-3 py-2"
					/>
					<input
						required
						placeholder={t("book.phone")}
						value={phone}
						onChange={(event) => setPhone(event.target.value)}
						className="rounded-xl border border-nude px-3 py-2"
					/>
					<input
						type="email"
						placeholder={t("book.email")}
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						className="rounded-xl border border-nude px-3 py-2"
					/>
					<label className="flex gap-2 text-sm">
						<input
							type="checkbox"
							checked={consentTreatment}
							onChange={(event) => setConsentTreatment(event.target.checked)}
						/>
						{t("book.consentTreatment")}
					</label>
					<label className="flex gap-2 text-sm">
						<input
							type="checkbox"
							checked={consentPolicy}
							onChange={(event) => setConsentPolicy(event.target.checked)}
						/>
						<Link to="/booking-policy" className="underline">
							{t("book.consentPolicy")}
						</Link>
					</label>
					<Button type="submit" disabled={!consentTreatment || !consentPolicy}>
						{t("book.next")}
					</Button>
				</form>
			) : null}

			{step === 5 ? (
				<div className="space-y-4 rounded-2xl border border-nude p-5">
					<p>{summary.service}</p>
					<p>
						{summary.startsAt
							? new Date(summary.startsAt).toLocaleString(
									locale === "en" ? "en-GB" : "ar-EG",
									{ dateStyle: "medium", timeStyle: "short" },
								)
							: ""}
					</p>
					<p>
						{summary.name} · {summary.phone}
					</p>
					<Button type="button" onClick={() => book.mutate()} disabled={book.isPending}>
						{t("book.confirm")}
					</Button>
					{book.isError ? <p className="text-sm text-rose-brown">{String(book.error)}</p> : null}
				</div>
			) : null}

			{step === 6 && result ? (
				<div className="space-y-3 rounded-2xl border border-champagne p-5">
					<p className="font-serif text-3xl">{result.publicRef}</p>
					<p className="text-sm">{t("book.keepRef")}</p>
					<Link className="block underline" to={`/my-booking?ref=${encodeURIComponent(result.publicRef)}`}>
						{t("nav.myBooking")}
					</Link>
					{result.manageToken ? (
						<Link className="block underline" to={`/booking/manage?token=${result.manageToken}`}>
							{t("book.manage")}
						</Link>
					) : null}
				</div>
			) : null}
		</section>
	);
}
