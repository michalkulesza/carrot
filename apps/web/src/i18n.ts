import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import en from '@carrot/shared/locales/en'
import { i18nSettings } from '@carrot/shared/i18n'
import {
  resolveSupportedLocale,
  type SupportedLocale,
} from '@carrot/shared/supportedLocales'

// Screen readers pick the speech voice from <html lang> (WCAG 3.1.1), so it must name the
// language actually shown: the resolved supported locale, never a raw "pt-BR" or an unsupported one.
const syncDocumentLanguage = (language?: string) => {
  document.documentElement.lang =
    resolveSupportedLocale(language ?? i18n.language) ?? 'en'
}

// English ships in the main bundle (it is the fallback); every other locale is its own chunk.
const LOCALE_LOADERS: Record<
  Exclude<SupportedLocale, 'en'>,
  () => Promise<{ default: Record<string, unknown> }>
> = {
  de: () => import('@carrot/shared/locales/de'),
  pl: () => import('@carrot/shared/locales/pl'),
  fr: () => import('@carrot/shared/locales/fr'),
  es: () => import('@carrot/shared/locales/es'),
  it: () => import('@carrot/shared/locales/it'),
  pt: () => import('@carrot/shared/locales/pt'),
}

const pending = new Map<string, Promise<void>>()

/** Adds the locale's resources (once); resolves immediately for `en` and unknown codes. */
export const ensureLocaleLoaded = (language: string): Promise<void> => {
  const locale = resolveSupportedLocale(language)
  if (
    !locale ||
    locale === 'en' ||
    i18n.hasResourceBundle(locale, 'translation')
  )
    return Promise.resolve()

  let load = pending.get(locale)
  if (!load) {
    load = LOCALE_LOADERS[locale]()
      .then((module) => {
        i18n.addResourceBundle(
          locale,
          'translation',
          module.default,
          true,
          true
        )
      })
      .finally(() => pending.delete(locale))
    pending.set(locale, load)
  }

  return load
}

// Every switch (switcher, saved preference, detection) waits for its bundle, so the UI never
// shows a half-translated or English frame for the new language.
const changeLanguage = i18n.changeLanguage.bind(i18n)
i18n.changeLanguage = async (language, callback) => {
  if (language) {
    try {
      await ensureLocaleLoaded(language)
    } catch {
      // Offline or chunk missing: fall through; fallbackLng 'en' keeps the UI usable.
    }
  }

  return changeLanguage(language, callback)
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nSettings,
    resources: { en: { translation: en } },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'pk-language',
      // "pt-BR" / "en-US" collapse to the supported base locale so i18n.language is always one of
      // SUPPORTED_LOCALES (unsupported browser languages show the English fallback).
      convertDetectedLanguage: (code: string) =>
        resolveSupportedLocale(code) ?? 'en',
    },
  })

i18n.on('languageChanged', syncDocumentLanguage)
i18n.on('initialized', () => syncDocumentLanguage())
if (i18n.isInitialized) syncDocumentLanguage()

/** Resolves once the detected language's resources are loaded; render only after this. */
export const i18nReady: Promise<void> = ensureLocaleLoaded(i18n.language)
  .catch(() => {})
  .then(() => {
    // Re-emit so components bound to the (already initialised) instance pick up the bundle.
    void i18n.changeLanguage(i18n.language)
  })

export default i18n
