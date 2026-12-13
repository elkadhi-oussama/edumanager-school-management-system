import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './ar';
import { fr } from './fr';

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('edumanager_lang') : null;
const initialLang = savedLang === 'ar' || savedLang === 'fr' ? savedLang : 'fr';

export function applyDocumentDirection(lang: string) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem('edumanager_lang', lang);
  }
}

applyDocumentDirection(initialLang);

i18n.use(initReactI18next).init({
  resources: {
    fr: { translation: fr },
    ar: { translation: ar },
  },
  lng: initialLang,
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
});

i18n.on('languageChanged', applyDocumentDirection);

export default i18n;
