import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { LANG_COOKIE, type AppLocale } from "../../shared/locale";
import { useAppLocale } from "@/hooks/use-app-locale";

function persistLocale(locale: AppLocale): void {
	try {
		window.localStorage.setItem(LANG_COOKIE, locale);
	} catch {
		/* private mode */
	}
	document.cookie = `${LANG_COOKIE}=${locale}; path=/; max-age=31536000; SameSite=Lax`;
}

export function LanguageSwitcher() {
	const { i18n, t } = useTranslation();
	const locale = useAppLocale();
	const next: AppLocale = locale === "en" ? "ar" : "en";

	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			onClick={() => {
				persistLocale(next);
				const url = new URL(window.location.href);
				url.searchParams.set("lang", next);
				window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
				void i18n.changeLanguage(next);
			}}
		>
			{t("nav.language")}
		</Button>
	);
}
