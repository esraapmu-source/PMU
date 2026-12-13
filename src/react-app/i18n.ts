import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import ar from "./locales/ar.json";
import en from "./locales/en.json";

void i18n
	.use(LanguageDetector)
	.use(initReactI18next)
	.init({
		resources: {
			ar: { translation: ar },
			en: { translation: en },
		},
		lng: "en",
		fallbackLng: "en",
		supportedLngs: ["en", "ar"],
		interpolation: { escapeValue: false },
		detection: {
			order: ["querystring", "cookie", "localStorage"],
			caches: ["localStorage", "cookie"],
			lookupLocalStorage: "esraa-pmu-lang",
			lookupCookie: "esraa-pmu-lang",
			lookupQuerystring: "lang",
		},
	});

export default i18n;
