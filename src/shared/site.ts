import { z } from "zod";
import { INITIAL_SERVICES } from "./catalog";

export const BRAND_COLORS = {
	ivory: "#F8F3ED",
	nude: "#E2C9BC",
	roseBrown: "#B88C7D",
	champagne: "#C4A16A",
	deepBrown: "#35272D",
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
		taglineAr: "جمال. دقة. ثقة.",
		taglineEn: "Beauty. Precision. Confidence.",
		logoKey: null,
		colors: { ...BRAND_COLORS },
	},
	banner: {
		imageKey: null,
		headlineAr: "جمال. دقة. ثقة.",
		headlineEn: "Beauty. Precision. Confidence.",
		ctaHref: "/book",
	},
	social: {
		instagram: "",
		facebook: "",
		tiktok: "",
		whatsappE164: "",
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

export const DEFAULT_PAGES: Record<
	PublicPageSlug,
	{ titleAr: string; titleEn: string; bodyAr: string; bodyEn: string; excerptAr: string; excerptEn: string }
> = {
	home: {
		titleAr: "استوديو إسراء للماكياج الدائم",
		titleEn: "Esraa PMU Studio",
		excerptAr: "منصة استوديو ماكياج دائم في القاهرة.",
		excerptEn: "A permanent makeup studio in Cairo.",
		bodyAr:
			"استوديو هادئ للماكياج الدائم في القاهرة. الحجز والمحتوى التسويقي يُنشران بعد موافقة المالكة. لا نعرض نتائج علاجات مختلقة.",
		bodyEn:
			"A calm permanent makeup studio in Cairo. Booking and marketing photography appear only after the owner publishes them. We do not display fabricated treatment results.",
	},
	about: {
		titleAr: "عن الممارسة",
		titleEn: "About the practitioner",
		excerptAr: "سيرة مهنية من لوحة المحتوى.",
		excerptEn: "Biography from the content manager.",
		bodyAr: "تُضاف السيرة المهنية من لوحة الإدارة بعد المراجعة. هذه صفحة هيكلية دون ادعاءات طبية.",
		bodyEn:
			"The practitioner biography is published from the admin content manager after review. This page does not make medical claims.",
	},
	faq: {
		titleAr: "الأسئلة",
		titleEn: "FAQ",
		excerptAr: "أسئلة تشغيلية دون ادعاءات طبية.",
		excerptEn: "Operational questions, not medical claims.",
		bodyAr:
			"كيف أحجز؟ من صفحة الحجز بعد تفعيل الخدمة.\nهل الأسعار بالجنيه؟ نعم، والأسعار الحالية تظهر في صفحة الخدمات.\nهل توجد صور قبل وبعد؟ فقط بعد موافقة تسويقية من العميلة ونشر المالكة.",
		bodyEn:
			"How do I book? Use the booking page once a service is enabled.\nAre prices in EGP? Yes; current prices appear on the services page.\nAre there before-and-after photos? Only after a client marketing consent and owner publish.",
	},
	contact: {
		titleAr: "تواصل",
		titleEn: "Contact",
		excerptAr: "البريد: Esraapmu@gmail.com",
		excerptEn: "Email: Esraapmu@gmail.com",
		bodyAr: "البريد: Esraapmu@gmail.com\nواتساب يظهر بعد حفظه في الإعدادات.",
		bodyEn: "Email: Esraapmu@gmail.com\nWhatsApp appears after it is saved in settings.",
	},
	gallery: {
		titleAr: "قبل وبعد",
		titleEn: "Before & after",
		excerptAr: "لا صور تسويقية معتمدة بعد.",
		excerptEn: "No owner-approved marketing photographs yet.",
		bodyAr: "لا توجد صور تسويقية معتمدة بعد. لن نعرض وجوهًا وهمية أو نتائج مختلقة.",
		bodyEn:
			"No owner-approved marketing photographs yet. We will not display stock faces or fabricated results.",
	},
	reviews: {
		titleAr: "الآراء",
		titleEn: "Reviews",
		excerptAr: "لا آراء معتمدة للعرض.",
		excerptEn: "No approved reviews to display.",
		bodyAr: "لا آراء معتمدة للعرض. لا ننشئ شهادات وهمية.",
		bodyEn: "No approved reviews to display. We do not invent testimonials.",
	},
	book: {
		titleAr: "الحجز",
		titleEn: "Booking",
		excerptAr: "مدخل الحجز.",
		excerptEn: "Booking entry.",
		bodyAr:
			"معالج الحجز يُفعَّل بعد ضبط ساعات العمل ومدة كل خدمة من المالكة. لا حجز دون اتصال بالإنترنت.",
		bodyEn:
			"The booking wizard opens after the owner configures working hours and each service. Offline booking is not supported.",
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
			"Appointments default to manual approval. Studio-specific rules will be added before booking is enabled.",
	},
};

export const CATALOG_FOR_SEO = INITIAL_SERVICES.map((service) => ({
	slug: service.slug,
	nameAr: service.nameAr,
	nameEn: service.nameEn,
	priceEgp: service.priceEgp,
}));
