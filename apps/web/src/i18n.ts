import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { i18nBaseConfig } from '@carrot/shared/i18n'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'

// Screen readers pick the speech voice from <html lang> (WCAG 3.1.1), so it must name the
// language actually shown: the resolved supported locale, never a raw "pt-BR" or an unsupported one.
const syncDocumentLanguage = (language?: string) => {
  document.documentElement.lang =
    resolveSupportedLocale(language ?? i18n.language) ?? 'en'
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nBaseConfig,
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'pk-language',
    },
  })

i18n.on('languageChanged', syncDocumentLanguage)
i18n.on('initialized', () => syncDocumentLanguage())
// Resources are bundled, so init is normally synchronous; cover that case without waiting.
if (i18n.isInitialized) syncDocumentLanguage()

export default i18n
