import { useQuery } from "@tanstack/react-query";
import { DEFAULT_SITE } from "../../shared/site";
import { useAppLocale } from "./use-app-locale";

export type PublicSitePayload = {
	site: typeof DEFAULT_SITE;
	pages: Record<string, { title: string; body: string; excerpt: string }>;
	services: Array<{
		slug: string;
		nameAr: string;
		nameEn: string;
		priceEgp: number;
		descriptionAr: string;
		descriptionEn: string;
		imageKey: string | null;
	}>;
	galleryCount: number;
	reviewCount: number;
	locale: "ar" | "en";
};

export function usePublicSite() {
	const locale = useAppLocale();
	return useQuery({
		queryKey: ["public-site", locale],
		queryFn: async (): Promise<PublicSitePayload> => {
			const response = await fetch(`/api/public/site?lang=${locale}`);
			if (!response.ok) throw new Error(`site ${response.status}`);
			return (await response.json()) as PublicSitePayload;
		},
	});
}

export function mediaUrl(key: string | null | undefined): string | undefined {
	if (!key) return undefined;
	if (key.startsWith("/")) return key;
	return `/cdn/public/${encodeURIComponent(key)}`;
}
