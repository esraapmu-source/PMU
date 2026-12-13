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
		lng: "ar",
		fallbackLng: "ar",
		supportedLngs: ["ar", "en"],
		interpolation: { escapeValue: false },
		detection: {
			order: ["localStorage", "querystring"],
			caches: ["localStorage"],
			lookupLocalStorage: "esraa-pmu-lang",
		},
	});

export default i18n;
