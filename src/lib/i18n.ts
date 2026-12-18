import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import es from '@/i18n/locales/es.json';

export const resources = {
  es: { translation: es },
} as const;

const deviceLanguage = getLocales()[0]?.languageCode ?? 'es';

if (!i18n.isInitialized) {
  // Uso estándar de i18next; la regla confunde el método `use` de la instancia con el export nombrado.
  // eslint-disable-next-line import/no-named-as-default-member
  void i18n.use(initReactI18next).init({
    resources,
    lng: deviceLanguage in resources ? deviceLanguage : 'es',
    fallbackLng: 'es',
    interpolation: { escapeValue: false },
  });
}

export default i18n;
