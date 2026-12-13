import { useQuery } from "@tanstack/react-query";
import { DEFAULT_SITE } from "../../shared/site";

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

async function fetchSite(): Promise<PublicSitePayload> {
	const response = await fetch("/api/public/site");
	if (!response.ok) throw new Error(`site ${response.status}`);
	return (await response.json()) as PublicSitePayload;
}

export function usePublicSite() {
	return useQuery({
		queryKey: ["public-site"],
		queryFn: fetchSite,
	});
}

export function mediaUrl(key: string | null | undefined): string | undefined {
	return key ? `/cdn/public/${encodeURIComponent(key)}` : undefined;
}
