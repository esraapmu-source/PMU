import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

export function LanguageSwitcher() {
	const { i18n, t } = useTranslation();
	const next = i18n.resolvedLanguage === "en" ? "ar" : "en";

	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			onClick={() => void i18n.changeLanguage(next)}
		>
			{t("nav.language")}
		</Button>
	);
}
