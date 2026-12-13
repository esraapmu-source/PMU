import { useTranslation } from "react-i18next";
import { resolveLocale, type AppLocale } from "../../shared/locale";

export function useAppLocale(): AppLocale {
	const { i18n } = useTranslation();
	return resolveLocale(i18n.resolvedLanguage);
}
