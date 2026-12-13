import { useEffect } from "react";
import { useTranslation } from "react-i18next";

export function useDocumentDirection() {
	const { i18n } = useTranslation();

	useEffect(() => {
		const lang = i18n.resolvedLanguage === "en" ? "en" : "ar";
		const dir = lang === "ar" ? "rtl" : "ltr";
		document.documentElement.lang = lang;
		document.documentElement.dir = dir;
	}, [i18n.resolvedLanguage]);
}
