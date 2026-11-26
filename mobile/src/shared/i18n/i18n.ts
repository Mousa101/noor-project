import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './ar.json';

/**
 * Arabic is the primary language (NFR-8). English strings are added when the English UI is designed.
 * Copy comes from the approved Stitch screens; screens whose export shows English placeholder titles get
 * their Arabic copy from the design owner (D-30).
 */
i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar } },
  lng: 'ar',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
