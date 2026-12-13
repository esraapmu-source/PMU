import { useEffect } from "react";
import { localeDirection } from "../../shared/locale";
import { useAppLocale } from "./use-app-locale";

export function useDocumentDirection() {
	const locale = useAppLocale();

	useEffect(() => {
		document.documentElement.lang = locale;
		document.documentElement.dir = localeDirection(locale);
	}, [locale]);
}
