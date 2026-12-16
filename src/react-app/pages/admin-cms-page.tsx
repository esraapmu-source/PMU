import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { usePublicConfig } from "@/hooks/use-public-config";
import { adminJson } from "@/lib/admin-api";
import { prepareImage } from "@/lib/image-prepare";
import { Button } from "@/components/ui/button";
import { AdminCreateFold } from "@/components/admin-fold";
import { DEFAULT_SITE, PUBLIC_PAGE_SLUGS, type SiteDocument } from "../../shared/site";

function CmsEditor() {
	const { t } = useTranslation();
	const { getToken } = useAuth();
	const queryClient = useQueryClient();
	const [slug, setSlug] = useState<(typeof PUBLIC_PAGE_SLUGS)[number]>("home");
	const [locale, setLocale] = useState<"ar" | "en">("en");
	const [title, setTitle] = useState("");
	const [body, setBody] = useState("");
	const [excerpt, setExcerpt] = useState("");
	const [status, setStatus] = useState<"draft" | "preview" | "published">("draft");
	const [draft, setDraft] = useState<SiteDocument>(DEFAULT_SITE);

	const siteQuery = useQuery({
		queryKey: ["admin-cms-site"],
		queryFn: () =>
			adminJson<{ draft: SiteDocument; published: SiteDocument }>(
				"/api/admin/cms/site",
				getToken,
			),
	});

	const saveSite = useMutation({
		mutationFn: (value: SiteDocument) =>
			adminJson("/api/admin/cms/site", getToken, {
				method: "PUT",
				body: JSON.stringify(value),
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-cms-site"] }),
	});

	const publish = useMutation({
		mutationFn: () =>
			adminJson("/api/admin/cms/publish", getToken, { method: "POST" }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["public-site"] }),
	});

	const savePage = useMutation({
		mutationFn: () =>
			adminJson(`/api/admin/cms/pages/${slug}`, getToken, {
				method: "PUT",
				body: JSON.stringify({ locale, title, body, excerpt, status }),
			}),
	});

	const upload = async (purpose: string, onKey: (key: string) => void) => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "image/jpeg,image/png,image/webp";
		input.onchange = async () => {
			const file = input.files?.[0];
			if (!file) return;
			const prepared = await prepareImage(file);
			const form = new FormData();
			form.set("file", prepared.file);
			form.set("thumb", prepared.thumb);
			form.set("storage", "public");
			form.set("purpose", purpose);
			const token = await getToken();
			const headers = new Headers();
			if (token) headers.set("Authorization", `Bearer ${token}`);
			const response = await fetch("/api/admin/media/upload", {
				method: "POST",
				headers,
				body: form,
			});
			if (!response.ok) throw new Error("upload_failed");
			const json = (await response.json()) as { key: string };
			onKey(json.key);
		};
		input.click();
	};

	const current: SiteDocument = {
		...(siteQuery.data?.draft ?? draft),
		location: {
			...DEFAULT_SITE.location,
			...(siteQuery.data?.draft ?? draft).location,
		},
		social: {
			...DEFAULT_SITE.social,
			...(siteQuery.data?.draft ?? draft).social,
		},
	};

	return (
		<section className="space-y-8">
			<div>
				<h1 className="font-serif text-4xl">{t("admin.cms")}</h1>
				<p className="mt-2 text-deep-brown/70">{t("admin.cmsHelp")}</p>
			</div>
			<AdminCreateFold label={t("admin.cms")}>
			<div className="grid gap-3 md:grid-cols-2">
				<label className="text-sm">
					{t("admin.brandAr")}
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.branding.nameAr}
						onBlur={(event) =>
							setDraft({
								...current,
								branding: { ...current.branding, nameAr: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					{t("admin.brandEn")}
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.branding.nameEn}
						onBlur={(event) =>
							setDraft({
								...current,
								branding: { ...current.branding, nameEn: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Instagram
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.social.instagram}
						onBlur={(event) =>
							setDraft({
								...current,
								social: { ...current.social, instagram: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Facebook
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.social.facebook}
						onBlur={(event) =>
							setDraft({
								...current,
								social: { ...current.social, facebook: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					WhatsApp
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.social.whatsappE164}
						onBlur={(event) =>
							setDraft({
								...current,
								social: { ...current.social, whatsappE164: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					TikTok
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.social.tiktok}
						placeholder="https://www.tiktok.com/@…"
						onBlur={(event) =>
							setDraft({
								...current,
								social: { ...current.social, tiktok: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Banner headline (EN)
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.banner.headlineEn}
						onBlur={(event) =>
							setDraft({
								...current,
								banner: { ...current.banner, headlineEn: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Banner headline (AR)
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.banner.headlineAr}
						onBlur={(event) =>
							setDraft({
								...current,
								banner: { ...current.banner, headlineAr: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Primary CTA link
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.banner.ctaHref}
						onBlur={(event) =>
							setDraft({
								...current,
								banner: { ...current.banner, ctaHref: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm">
					Ivory
					<input
						type="color"
						className="mt-1 h-10 w-full rounded-xl border border-nude"
						defaultValue={current.branding.colors.ivory}
						onBlur={(event) =>
							setDraft({
								...current,
								branding: {
									...current.branding,
									colors: { ...current.branding.colors, ivory: event.target.value },
								},
							})
						}
					/>
				</label>
				<label className="text-sm">
					Rose brown
					<input
						type="color"
						className="mt-1 h-10 w-full rounded-xl border border-nude"
						defaultValue={current.branding.colors.roseBrown}
						onBlur={(event) =>
							setDraft({
								...current,
								branding: {
									...current.branding,
									colors: { ...current.branding.colors, roseBrown: event.target.value },
								},
							})
						}
					/>
				</label>
				<label className="text-sm">
					Deep brown
					<input
						type="color"
						className="mt-1 h-10 w-full rounded-xl border border-nude"
						defaultValue={current.branding.colors.deepBrown}
						onBlur={(event) =>
							setDraft({
								...current,
								branding: {
									...current.branding,
									colors: { ...current.branding.colors, deepBrown: event.target.value },
								},
							})
						}
					/>
				</label>
				<div className="sm:col-span-2 grid gap-2 text-sm">
					<p className="font-medium">Page visibility</p>
					{(
						[
							"home",
							"services",
							"gallery",
							"about",
							"reviews",
							"faq",
							"contact",
							"book",
						] as const
					).map((key) => (
						<label key={key} className="flex items-center gap-2">
							<input
								type="checkbox"
								checked={current.visibility[key] !== false}
								onChange={(event) =>
									setDraft({
										...current,
										visibility: { ...current.visibility, [key]: event.target.checked },
									})
								}
							/>
							{key}
						</label>
					))}
				</div>
				<label className="text-sm sm:col-span-2">
					Address (AR)
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.location.addressAr}
						onBlur={(event) =>
							setDraft({
								...current,
								location: { ...current.location, addressAr: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm sm:col-span-2">
					Address (EN)
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.location.addressEn}
						onBlur={(event) =>
							setDraft({
								...current,
								location: { ...current.location, addressEn: event.target.value },
							})
						}
					/>
				</label>
				<label className="text-sm sm:col-span-2">
					Maps URL
					<input
						className="mt-1 w-full rounded-xl border border-nude px-3 py-2"
						defaultValue={current.location.mapsUrl}
						onBlur={(event) =>
							setDraft({
								...current,
								location: { ...current.location, mapsUrl: event.target.value },
							})
						}
					/>
				</label>
			</div>
			<div className="grid gap-3 sm:grid-cols-2">
				<div className="rounded-2xl border border-nude p-3 text-sm">
					<p className="font-medium">{t("admin.logoSlot")}</p>
					<p className="text-deep-brown/65">{t("admin.logoWhere")}</p>
					{current.branding.logoKey ? (
						<img
							src={`/cdn/public/${encodeURIComponent(current.branding.logoKey)}`}
							alt=""
							className="mt-2 h-16 object-contain"
						/>
					) : null}
				</div>
				<div className="rounded-2xl border border-nude p-3 text-sm">
					<p className="font-medium">{t("admin.bannerSlot")}</p>
					<p className="text-deep-brown/65">{t("admin.bannerWhere")}</p>
					{current.banner.imageKey ? (
						<img
							src={`/cdn/public/${encodeURIComponent(current.banner.imageKey)}`}
							alt=""
							className="mt-2 h-20 w-full rounded-lg object-cover"
						/>
					) : null}
				</div>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button type="button" onClick={() => upload("logo", (key) => {
					const next = { ...current, branding: { ...current.branding, logoKey: key } };
					setDraft(next);
					saveSite.mutate(next);
				})}>
					{t("admin.uploadLogo")}
				</Button>
				<Button
					type="button"
					variant="outline"
					onClick={() => upload("banner", (key) => {
						const next = { ...current, banner: { ...current.banner, imageKey: key } };
						setDraft(next);
						saveSite.mutate(next);
					})}
				>
					{t("admin.uploadBanner")}
				</Button>
				<Button type="button" variant="gold" onClick={() => saveSite.mutate(draft)}>
					{t("admin.saveDraft")}
				</Button>
				<Button type="button" onClick={() => publish.mutate()}>
					{t("admin.publish")}
				</Button>
			</div>
			</AdminCreateFold>
			<AdminCreateFold label={t("admin.pages")}>
			<div className="rounded-2xl border border-nude p-4 space-y-3">
				<h2 className="font-serif text-2xl">{t("admin.pages")}</h2>
				<div className="flex flex-wrap gap-2">
					<select
						value={slug}
						onChange={(event) =>
							setSlug(event.target.value as (typeof PUBLIC_PAGE_SLUGS)[number])
						}
						className="rounded-xl border border-nude px-3 py-2"
					>
						{PUBLIC_PAGE_SLUGS.map((value) => (
							<option key={value} value={value}>
								{value}
							</option>
						))}
					</select>
					<select
						value={locale}
						onChange={(event) => setLocale(event.target.value as "ar" | "en")}
						className="rounded-xl border border-nude px-3 py-2"
					>
						<option value="en">en</option>
						<option value="ar">ar</option>
					</select>
					<select
						value={status}
						onChange={(event) =>
							setStatus(event.target.value as "draft" | "preview" | "published")
						}
						className="rounded-xl border border-nude px-3 py-2"
					>
						<option value="draft">draft</option>
						<option value="preview">preview</option>
						<option value="published">published</option>
					</select>
				</div>
				<input
					value={title}
					onChange={(event) => setTitle(event.target.value)}
					placeholder="Title"
					className="w-full rounded-xl border border-nude px-3 py-2"
				/>
				<input
					value={excerpt}
					onChange={(event) => setExcerpt(event.target.value)}
					placeholder="Excerpt / social preview"
					className="w-full rounded-xl border border-nude px-3 py-2"
				/>
				<textarea
					value={body}
					onChange={(event) => setBody(event.target.value)}
					rows={8}
					className="w-full rounded-xl border border-nude px-3 py-2"
				/>
				<Button type="button" onClick={() => savePage.mutate()}>
					{t("admin.savePage")}
				</Button>
			</div>
			</AdminCreateFold>
		</section>
	);
}

export function AdminCmsPage() {
	const { t } = useTranslation();
	const config = usePublicConfig();
	if (!config.data?.clerkPublishableKey) {
		return (
			<section>
				<h1 className="font-serif text-4xl">{t("admin.cms")}</h1>
				<p className="mt-4 max-w-xl text-deep-brown/75">{t("admin.cmsLocked")}</p>
			</section>
		);
	}
	return <CmsEditor />;
}
