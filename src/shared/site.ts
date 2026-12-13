import { z } from "zod";
import { INITIAL_SERVICES } from "./catalog";

export const BRAND_COLORS = {
	ivory: "#FAF7F5",
	nude: "#E8D9CF",
	roseBrown: "#C4A094",
	champagne: "#D0B89A",
	deepBrown: "#3A2F2C",
} as const;

export const PUBLIC_PAGE_SLUGS = [
	"home",
	"about",
	"faq",
	"contact",
	"gallery",
	"reviews",
	"book",
	"privacy",
	"booking-policy",
] as const;

export type PublicPageSlug = (typeof PUBLIC_PAGE_SLUGS)[number];

export const siteVisibilitySchema = z.object({
	home: z.boolean(),
	services: z.boolean(),
	gallery: z.boolean(),
	about: z.boolean(),
	reviews: z.boolean(),
	faq: z.boolean(),
	contact: z.boolean(),
	book: z.boolean(),
});

export const siteDocumentSchema = z.object({
	branding: z.object({
		nameAr: z.string().min(1),
		nameEn: z.string().min(1),
		taglineAr: z.string().min(1),
		taglineEn: z.string().min(1),
		logoKey: z.string().nullable(),
		colors: z.object({
			ivory: z.string(),
			nude: z.string(),
			roseBrown: z.string(),
			champagne: z.string(),
			deepBrown: z.string(),
		}),
	}),
	banner: z.object({
		imageKey: z.string().nullable(),
		headlineAr: z.string(),
		headlineEn: z.string(),
		ctaHref: z.string(),
	}),
	social: z.object({
		instagram: z.string(),
		facebook: z.string(),
		tiktok: z.string(),
		whatsappE164: z.string(),
	}),
	location: z
		.object({
			addressAr: z.string(),
			addressEn: z.string(),
			mapsUrl: z.string(),
		})
		.default({
			addressAr: "تقاطع شارع النحاس مع شارع الفاتح أعلى بنك MID",
			addressEn:
				"Intersection of El-Nahhas Street and Al-Fateh Street, above MID Bank",
			mapsUrl: "https://maps.google.com/?q=30.793297,30.996325",
		}),
	visibility: siteVisibilitySchema,
	quotas: z.object({
		maxFileBytes: z.number().int().positive(),
		maxPublicBytes: z.number().int().positive(),
		maxPrivateBytes: z.number().int().positive(),
	}),
});

export type SiteDocument = z.infer<typeof siteDocumentSchema>;

export const DEFAULT_SITE: SiteDocument = {
	branding: {
		nameAr: "استوديو إسراء للماكياج الدائم",
		nameEn: "Esraa PMU Studio",
		taglineAr: "Let's Glow — ماكياج دائم",
		taglineEn: "Let's Glow — Semi Permanent Makeup",
		logoKey: null,
		colors: { ...BRAND_COLORS },
	},
	banner: {
		imageKey: null,
		headlineAr: "Let's Glow — ماكياج دائم في طنطا",
		headlineEn: "Let's Glow — Semi Permanent Makeup in Tanta",
		ctaHref: "/book",
	},
	social: {
		instagram: "https://www.instagram.com/lets_glow0",
		facebook: "https://www.facebook.com/share/1eknPPeaSi/",
		tiktok: "",
		whatsappE164: "https://wa.me/message/GWCJEZF4FL5VF1",
	},
	location: {
		addressAr: "تقاطع شارع النحاس مع شارع الفاتح أعلى بنك MID",
		addressEn:
			"Intersection of El-Nahhas Street and Al-Fateh Street, above MID Bank",
		mapsUrl: "https://maps.google.com/?q=30.793297,30.996325",
	},
	visibility: {
		home: true,
		services: true,
		gallery: true,
		about: true,
		reviews: true,
		faq: true,
		contact: true,
		book: true,
	},
	quotas: {
		maxFileBytes: 1_500_000,
		maxPublicBytes: 200 * 1024 * 1024,
		maxPrivateBytes: 1024 * 1024 * 1024,
	},
};

export const HOME_HERO = {
	titleAr: "جمال. دقة. ثقة.",
	titleEn: "Beauty. Precision. Confidence.",
	bodyAr:
		"جمال يبقى يشبهك: حواجب بتقنية الشعر، تظليل ناعم، وتوريد شفاه بلونك. دقة في الرسم وفي كل شعرة. ثقة تخرجين بها من الاستوديو. مسيرة رائدة منذ ٢٠١٨ — من أوائل الأصوات التي رفعت هذا الفن بذوق وضمير ومستوى ما زال يُلهم.",
	bodyEn:
		"Beauty that still looks like you: hair-stroke brows, soft shading, and a lip blush in your own colour. Precision in the mapping and in every stroke. Confidence you leave the studio wearing. A pioneering journey since 2018 — among the earliest voices to elevate this craft with artistry, integrity, and a standard that continues to inspire.",
	noteAr:
		"الصور أعلاه من نتائج الاستوديو الحقيقية، وتُنشر بموافقة التسويق فقط. لا نعرض نتائج مختلقة.",
	noteEn:
		"The photos above are real studio results, published only with marketing consent. We do not show made-up results.",
} as const;

export const DEFAULT_PAGES: Record<
	PublicPageSlug,
	{ titleAr: string; titleEn: string; bodyAr: string; bodyEn: string; excerptAr: string; excerptEn: string }
> = {
	home: {
		titleAr: HOME_HERO.titleAr,
		titleEn: HOME_HERO.titleEn,
		excerptAr: "حواجب شعرية وتظليل وتوريد شفاه في طنطا — إسراء ماهر.",
		excerptEn: "Hair-stroke brows, shading, and lip blush in Tanta — Israa Maher.",
		bodyAr: HOME_HERO.bodyAr,
		bodyEn: HOME_HERO.bodyEn,
	},
	about: {
		titleAr: "عن الممارسة",
		titleEn: "About the practitioner",
		excerptAr: "سيرة مهنية من لوحة المحتوى.",
		excerptEn: "Studio biography from the content manager.",
		bodyAr:
			"إسراء ماهر — Let's Glow. ماكياج دائم (حواجب وشفاه) في طنطا. هذه الصفحة لا تقدّم ادعاءات طبية.",
		bodyEn:
			"Israa Maher — Let's Glow. Semi-permanent makeup (brows and lips) in Tanta. This page does not make medical claims.",
	},
	faq: {
		titleAr: "الأسئلة",
		titleEn: "Frequently asked questions",
		excerptAr: "أسئلة تشغيلية دون ادعاءات طبية.",
		excerptEn: "Operational questions, not medical claims.",
		bodyAr:
			"كيف أحجز؟ من صفحة الحجز بعد تفعيل الخدمة.\nهل الأسعار بالجنيه؟ نعم، والأسعار الحالية تظهر في صفحة الخدمات.\nهل توجد صور قبل وبعد؟ فقط بعد موافقة تسويقية من العميلة ونشر المالكة.",
		bodyEn:
			"How do I book? From the booking page after the service is enabled.\nAre prices in EGP? Yes, and current prices appear on the services page.\nAre there before-and-after photos? Only after the client gives marketing consent and the owner publishes them.",
	},
	contact: {
		titleAr: "تواصل",
		titleEn: "Contact",
		excerptAr: "البريد: Esraapmu@gmail.com",
		excerptEn: "Email: Esraapmu@gmail.com",
		bodyAr: "البريد: Esraapmu@gmail.com\nطنطا، مصر.",
		bodyEn: "Email: Esraapmu@gmail.com\nTanta, Egypt.",
	},
	gallery: {
		titleAr: "عميلاتنا العزيزات",
		titleEn: "Our precious clients",
		excerptAr: "حواجب وشفايف من الاستوديو.",
		excerptEn: "Brows and lips from the studio.",
		bodyAr:
			"أعمال حقيقية لعميلات الاستوديو — حواجب وشفايف — قبل وبعد ونتائج نهائية. لا نعرض نتائج مختلقة أو وجوهًا وهمية.",
		bodyEn:
			"Real client work from the studio — brows and lips — before & after and finished results. We do not show made-up results or fake faces.",
	},
	reviews: {
		titleAr: "آراء العميلات",
		titleEn: "Customers feedback",
		excerptAr: "رسائل وصفحات دفتر من عميلات حقيقيات.",
		excerptEn: "Real guestbook pages and messages from clients.",
		bodyAr:
			"عادة عزيزة في الاستوديو: تكتبين رأيك بخط يدك في دفتر يبقى للأبد. هذه الصور كما هي من العميلات — لا شهادات مختلقة.",
		bodyEn:
			"A cherished studio habit: write your opinion by hand in a book that lasts forever. These are the original photos from clients — we do not invent testimonials.",
	},
	book: {
		titleAr: "الحجز",
		titleEn: "Booking",
		excerptAr: "مدخل الحجز.",
		excerptEn: "Booking entry.",
		bodyAr:
			"معالج الحجز يُفعَّل بعد ضبط ساعات العمل ومدة كل خدمة من المالكة. لا حجز دون اتصال بالإنترنت.",
		bodyEn:
			"The booking flow opens after the owner sets working hours and the duration of each service. Booking is not available offline.",
	},
	privacy: {
		titleAr: "سياسة الخصوصية",
		titleEn: "Privacy policy",
		excerptAr: "مسودة قانونية للمراجعة.",
		excerptEn: "Legal draft for owner review.",
		bodyAr: "مسودة قانونية — راجعيها قبل الإطلاق. لا نستخدم بيانات عميلات حقيقية في التطوير.",
		bodyEn: "Legal draft — review before launch. Real client data is not used in development.",
	},
	"booking-policy": {
		titleAr: "سياسة الحجز",
		titleEn: "Booking policy",
		excerptAr: "المواعيد تتطلب موافقة.",
		excerptEn: "Appointments default to approval.",
		bodyAr: "المواعيد الافتراضية بانتظار موافقة الاستوديو. التفاصيل تُضاف قبل فتح الحجز.",
		bodyEn:
			"Appointments wait for studio approval by default. Studio details will be added before booking is turned on.",
	},
};

export const CATALOG_FOR_SEO = INITIAL_SERVICES.map((service) => ({
	slug: service.slug,
	nameAr: service.nameAr,
	nameEn: service.nameEn,
	priceEgp: service.priceEgp,
}));
