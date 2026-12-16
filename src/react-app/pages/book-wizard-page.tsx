import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAppLocale } from "@/hooks/use-app-locale";
import { publicServiceImage } from "../../shared/service-images";
import { cn } from "@/lib/utils";
import { normalizePhone } from "../../shared/phone";

type Service = {
	id: string;
	slug: string;
	nameAr: string;
	nameEn: string;
	currentPricePiasters: number;
	durationMinutes: number | null;
	imageKey: string | null;
};

type Slot = { startsAt: string; endsAt: string };

type BookingDraft = {
	step: number;
	serviceId: string;
	dateIso: string;
	startsAt: string;
	name: string;
	phone: string;
	email: string;
	consentTreatment: boolean;
	consentPolicy: boolean;
	waitName: string;
	waitPhone: string;
	waitDone: boolean;
	result: { publicRef: string; manageToken: string } | null;
};

const DRAFT_KEY = "esraa-pmu-booking-draft";

function readDraft(): BookingDraft | null {
	try {
		const raw = sessionStorage.getItem(DRAFT_KEY);
		if (!raw) return null;
		return JSON.parse(raw) as BookingDraft;
	} catch {
		return null;
	}
}

function writeDraft(draft: BookingDraft) {
	try {
		sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
	} catch {
		/* private mode */
	}
}

function bookingUrl() {
	return `${window.location.pathname}${window.location.search}`;
}

function historyState(extra: Record<string, unknown>) {
	const current = window.history.state;
	const base = current && typeof current === "object" ? (current as Record<string, unknown>) : {};
	return { ...base, ...extra };
}

function isBookingPath(path: string) {
	return path === "/book" || path.endsWith("/book");
}

export function BookWizardPage() {
	const { t } = useTranslation();
	const locale = useAppLocale();
	const navigate = useNavigate();
	const draft = useMemo(() => readDraft(), []);
	const [step, setStep] = useState(draft?.step ?? 1);
	const [serviceId, setServiceId] = useState(draft?.serviceId ?? "");
	const [dateIso, setDateIso] = useState(draft?.dateIso ?? "");
	const [startsAt, setStartsAt] = useState(draft?.startsAt ?? "");
	const [name, setName] = useState(draft?.name ?? "");
	const [phone, setPhone] = useState(draft?.phone ?? "");
	const [email, setEmail] = useState(draft?.email ?? "");
	const [consentTreatment, setConsentTreatment] = useState(draft?.consentTreatment ?? false);
	const [consentPolicy, setConsentPolicy] = useState(draft?.consentPolicy ?? false);
	const [result, setResult] = useState<{ publicRef: string; manageToken: string } | null>(
		draft?.result ?? null,
	);
	const [waitName, setWaitName] = useState(draft?.waitName ?? "");
	const [waitPhone, setWaitPhone] = useState(draft?.waitPhone ?? "");
	const [waitDone, setWaitDone] = useState(draft?.waitDone ?? false);
	const stepRef = useRef(step);
	stepRef.current = step;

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
			return (await response.json()) as {
				slots: Slot[];
				reserved: Slot[];
				held: Slot[];
				dayFull: boolean;
				closed: boolean;
			};
		},
	});

	const selected = services.data?.services.find((service) => service.id === serviceId);

	const book = useMutation({
		mutationFn: async () => {
			const normalizedPhone = normalizePhone(phone);
			if (!normalizedPhone) throw new Error(t("book.phoneDigits"));
			const idempotencyKey = crypto.randomUUID();
			const response = await fetch("/api/public/booking", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					serviceId,
					startsAt,
					name,
					phone: normalizedPhone,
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
			if (!response.ok) {
				throw new Error(json.error === "phone_digits" ? t("book.phoneDigits") : (json.error ?? "booking_failed"));
			}
			return json as { publicRef: string; manageToken: string };
		},
		onSuccess: (value) => {
			setResult(value);
			setStep(6);
			writeDraft({
				step: 6,
				serviceId,
				dateIso,
				startsAt,
				name,
				phone,
				email,
				consentTreatment,
				consentPolicy,
				waitName,
				waitPhone,
				waitDone,
				result: value,
			});
		},
	});

	const waitlist = useMutation({
		mutationFn: async () => {
			const normalizedPhone = normalizePhone(waitPhone);
			if (!normalizedPhone) throw new Error(t("book.phoneDigits"));
			const response = await fetch("/api/public/booking/waitlist", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					serviceId,
					dateIso,
					name: waitName.trim(),
					phone: normalizedPhone,
					locale,
					turnstileToken: "XXXX.DUMMY.TOKEN",
				}),
			});
			const json = (await response.json()) as { error?: string };
			if (!response.ok) {
				throw new Error(json.error === "phone_digits" ? t("book.phoneDigits") : (json.error ?? "waitlist_failed"));
			}
			return json;
		},
		onSuccess: () => setWaitDone(true),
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

	useEffect(() => {
		writeDraft({
			step,
			serviceId,
			dateIso,
			startsAt,
			name,
			phone,
			email,
			consentTreatment,
			consentPolicy,
			waitName,
			waitPhone,
			waitDone,
			result,
		});
	}, [
		step,
		serviceId,
		dateIso,
		startsAt,
		name,
		phone,
		email,
		consentTreatment,
		consentPolicy,
		waitName,
		waitPhone,
		waitDone,
		result,
	]);

	const bookPathRef = useRef(bookingUrl());
	const guardPushed = useRef(false);

	useEffect(() => {
		bookPathRef.current = isBookingPath(window.location.pathname) ? bookingUrl() : "/book";
		const pushGuard = (stepValue: number) => {
			window.history.pushState(
				historyState({ bookingGuard: true, bookingStep: stepValue }),
				"",
				bookPathRef.current,
			);
		};
		if (!guardPushed.current && stepRef.current < 6) {
			guardPushed.current = true;
			const state = window.history.state as { bookingGuard?: boolean } | null;
			if (!state?.bookingGuard) pushGuard(stepRef.current);
		}

		const onPop = () => {
			if (stepRef.current >= 6) return;
			const leftBooking = !isBookingPath(window.location.pathname);
			const nextStep = stepRef.current > 1 ? stepRef.current - 1 : 1;
			stepRef.current = nextStep;
			setStep(nextStep);
			const draft = readDraft();
			if (draft) writeDraft({ ...draft, step: nextStep });
			if (leftBooking) {
				navigate(bookPathRef.current, {
					replace: true,
					state: historyState({ bookingGuard: true, bookingStep: nextStep }),
				});
				return;
			}
			pushGuard(nextStep);
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [navigate]);

	function goTo(next: number) {
		setStep(next);
	}

	function goBack() {
		if (step <= 1 || step >= 6) return;
		setStep(step - 1);
	}

	const visibleSlots = useMemo(() => {
		const held = slots.data?.held ?? [];
		const reserved = slots.data?.reserved ?? [];
		const open = slots.data?.slots ?? [];
		const rows = new Map<string, { slot: Slot; kind: "held" | "booked" | "open" }>();
		for (const slot of held) rows.set(slot.startsAt, { slot, kind: "held" });
		for (const slot of reserved) {
			if (!rows.has(slot.startsAt)) rows.set(slot.startsAt, { slot, kind: "booked" });
		}
		for (const slot of open) {
			if (!rows.has(slot.startsAt)) rows.set(slot.startsAt, { slot, kind: "open" });
		}
		return [...rows.values()].sort((a, b) => a.slot.startsAt.localeCompare(b.slot.startsAt));
	}, [slots.data]);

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

			{step > 1 && step < 6 ? (
				<Button type="button" variant="outline" onClick={goBack}>
					{t("book.back")}
				</Button>
			) : null}

			{step === 1 ? (
				<ul className="grid gap-3">
					{(services.data?.services ?? []).map((service) => {
						const image = publicServiceImage(service.imageKey, service.slug);
						return (
							<li key={service.id}>
								<button
									type="button"
									className={cn(
										"flex w-full items-center gap-4 rounded-2xl border border-nude/70 bg-white/55 p-3 text-start transition hover:border-champagne/60",
										serviceId === service.id && "border-champagne ring-1 ring-champagne/40",
									)}
									onClick={() => {
										if (serviceId && serviceId !== service.id) setStartsAt("");
										setServiceId(service.id);
										goTo(2);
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
							onChange={(event) => {
								const next = event.target.value;
								setDateIso(next);
								if (startsAt && cairoDate(startsAt) !== next) setStartsAt("");
							}}
						/>
					</label>
					<Button type="button" onClick={() => goTo(3)} disabled={!dateIso}>
						{t("book.next")}
					</Button>
				</div>
			) : null}

			{step === 3 ? (
				<div className="space-y-3">
					{visibleSlots.map(({ slot, kind }) => {
						const locked = kind !== "open";
						const label = new Date(slot.startsAt).toLocaleTimeString(
							locale === "en" ? "en-GB" : "ar-EG",
							{
								timeZone: "Africa/Cairo",
								hour: "numeric",
								minute: "2-digit",
								hour12: true,
								numberingSystem: "latn",
							},
						);
						return (
							<button
								type="button"
								key={slot.startsAt}
								disabled={locked}
								className={cn(
									"w-full rounded-xl border border-nude px-4 py-3 text-start",
									locked && "cursor-not-allowed bg-nude/30 text-deep-brown/45",
									startsAt === slot.startsAt && "border-champagne ring-1 ring-champagne/40",
								)}
								onClick={() => {
									if (locked) return;
									setStartsAt(slot.startsAt);
									goTo(4);
								}}
							>
								{label}
								{kind === "held" ? ` · ${t("book.slotReserved")}` : ""}
								{kind === "booked" ? ` · ${t("book.slotBooked")}` : ""}
							</button>
						);
					})}
					{slots.data?.closed ? <p>{t("book.noSlots")}</p> : null}
					{slots.data?.dayFull ? (
						<div className="space-y-3 rounded-2xl border border-champagne/50 bg-white/70 p-4">
							<p className="font-medium">{t("book.waitlistTitle")}</p>
							<p className="text-sm text-deep-brown/75">{t("book.waitlistBody")}</p>
							{waitDone ? (
								<p className="text-sm">{t("book.waitlistDone")}</p>
							) : (
								<form
									className="space-y-2"
									onSubmit={(event) => {
										event.preventDefault();
										waitlist.mutate();
									}}
								>
									<input
										className="w-full rounded-xl border border-nude px-3 py-2"
										placeholder={t("book.name")}
										value={waitName}
										onChange={(event) => setWaitName(event.target.value)}
										required
									/>
									<input
										className="w-full rounded-xl border border-nude px-3 py-2"
										placeholder={t("book.phone")}
										value={waitPhone}
										onChange={(event) => setWaitPhone(event.target.value)}
										required
									/>
									<Button type="submit" disabled={waitlist.isPending}>
										{t("book.joinWaitlist")}
									</Button>
									{waitlist.isError ? (
										<p className="text-sm text-rose-brown">
											{waitlist.error instanceof Error && waitlist.error.message === t("book.phoneDigits")
												? t("book.phoneDigits")
												: t("book.waitlistError")}
										</p>
									) : null}
								</form>
							)}
						</div>
					) : null}
				</div>
			) : null}

			{step === 4 ? (
				<form
					className="grid gap-3"
					onSubmit={(event) => {
						event.preventDefault();
						goTo(5);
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
									{
										timeZone: "Africa/Cairo",
										dateStyle: "medium",
										timeStyle: "short",
										numberingSystem: "latn",
									},
								)
							: ""}
					</p>
					<p>
						{summary.name} · {summary.phone}
					</p>
					<Button type="button" onClick={() => book.mutate()} disabled={book.isPending}>
						{t("book.confirm")}
					</Button>
					{book.isError ? (
						<p className="text-sm text-rose-brown">
							{book.error instanceof Error ? book.error.message.replace(/^Error:\s*/, "") : t("book.confirm")}
						</p>
					) : null}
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

function cairoDate(iso: string) {
	return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
}
