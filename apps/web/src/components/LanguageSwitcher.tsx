import { useCallback, useMemo, useState } from 'react'
import { Globe } from 'react-feather'
import { useTranslation } from 'react-i18next'
import {
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
  resolveSupportedLocale,
} from '@carrot/shared/supportedLocales'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from './ContextMenu'
import { toAnchor } from './ContextMenu/helpers'
import type { ContextMenuAnchor, ContextMenuEntry } from './ContextMenu/types'

const TRIGGER_PROPS = { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }

const LanguageSwitcher = () => {
  const { i18n, t } = useTranslation()
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)

  const toggle = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const next = toAnchor(e.currentTarget.getBoundingClientRect())
    setAnchor((current) => (current ? null : next))
  }, [])
  const close = useCallback(() => setAnchor(null), [])

  const activeLocale = resolveSupportedLocale(i18n.language)
  const items = useMemo<ContextMenuEntry[]>(
    () =>
      SUPPORTED_LOCALES.map((code) => ({
        id: code,
        label: LOCALE_NATIVE_NAMES[code],
        // "pt-BR" in storage still means Portuguese is the active choice.
        checked: activeLocale === code,
        onSelect: () => {
          i18n.changeLanguage(code)
        },
      })),
    [i18n, activeLocale]
  )

  return (
    <div className="absolute top-4 right-4 z-raised">
      <button
        type="button"
        {...TRIGGER_PROPS}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        className="cursor-pointer p-2 rounded-full text-ink-secondary hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-action transition-colors"
        aria-label={t('auth.chooseLanguage')}
      >
        <Globe aria-hidden="true" size={18} />
      </button>
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={t('auth.chooseLanguage')}
          width={176}
          onClose={close}
        />
      )}
    </div>
  )
}

export default LanguageSwitcher
