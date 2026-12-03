import { AnimatePresence } from 'framer-motion'
import { useState, useRef, useEffect } from 'react'
import { Globe } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
} from '@carrot/shared/supportedLocales'
import PopupSurface from './PopupSurface'

const LANGUAGES = SUPPORTED_LOCALES.map((code) => ({
  code,
  label: LOCALE_NATIVE_NAMES[code],
}))

const getLanguageOptionClassName = (active: boolean) =>
  `w-full text-left px-3 py-2 text-sm transition-colors ${
    active
      ? 'bg-action/10 text-action-ink font-medium'
      : 'text-ink-body hover:bg-surface-card'
  }`

const LanguageSwitcher = () => {
  const { i18n, t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)

    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function select(code: string) {
    i18n.changeLanguage(code)
    setOpen(false)
  }

  return (
    <div ref={ref} className="absolute top-4 right-4 z-10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="p-2 rounded-full text-ink-secondary hover:bg-control hover:text-ink transition-colors"
        aria-label={t('auth.chooseLanguage')}
      >
        <Globe size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <PopupSurface className="absolute right-0 mt-1 w-36 rounded-xl bg-surface-raised border border-line shadow-lg overflow-hidden">
            {LANGUAGES.map(({ code, label }) => (
              <button
                key={code}
                type="button"
                onClick={() => select(code)}
                className={getLanguageOptionClassName(i18n.language === code)}
              >
                {label}
              </button>
            ))}
          </PopupSurface>
        )}
      </AnimatePresence>
    </div>
  )
}

export default LanguageSwitcher
