import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HelpCircle } from 'react-feather'
import { toast } from '@heroui/react'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../../ContextMenu'
import type { ContextMenuEntry } from '../../ContextMenu/types'
import { useMenuAnchor } from '../../ContextMenu/useMenuAnchor'
import { FOCUS_RING, HOVER_WASH, getFadeClass } from '../styles'
import { FEEDBACK_ICON_PATH, PRIVACY_ICON_PATH } from '../Icons'
import { openFeedbackForm } from './openFeedbackForm'

// Clicking the open menu's own trigger must toggle it, not close it and reopen it.
const TRIGGER_PROPS = { [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }
const MENU_WIDTH = 220
const PRIVACY_POLICY_URL = 'https://carrot.xcxz.xyz/privacy-policy'

interface HelpMenuProps {
  folded: boolean
}

const HelpMenu = ({ folded }: HelpMenuProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const openingRef = useRef(false)
  const measured = useMenuAnchor(open, folded, triggerRef)
  const label = t('nav.helpFeedback')

  const toggle = useCallback(() => setOpen((value) => !value), [])
  const close = useCallback(() => setOpen(false), [])

  const handleFeedback = useCallback(async () => {
    if (openingRef.current) return

    openingRef.current = true
    try {
      if (!(await openFeedbackForm())) {
        toast.danger(t('help.feedbackUnavailable'), { timeout: 4000 })
      }
    } finally {
      openingRef.current = false
    }
  }, [t])

  const handlePrivacy = useCallback(() => {
    window.open(PRIVACY_POLICY_URL, '_blank', 'noopener,noreferrer')
  }, [])

  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'feedback',
        label: t('help.sendFeedback'),
        iconPath: FEEDBACK_ICON_PATH,
        onSelect: handleFeedback,
      },
      {
        id: 'privacy',
        label: t('settings.privacyPolicy'),
        iconPath: PRIVACY_ICON_PATH,
        onSelect: handlePrivacy,
      },
    ],
    [t, handleFeedback, handlePrivacy]
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        {...TRIGGER_PROPS}
        aria-haspopup="menu"
        aria-expanded={open}
        title={folded ? label : undefined}
        aria-label={folded ? label : undefined}
        className={`flex h-9 w-full items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 text-sm font-medium text-sidebar-ink ${HOVER_WASH} ${FOCUS_RING}`}
      >
        <HelpCircle size={18} className="shrink-0 text-sidebar-icon" />
        <span aria-hidden={folded} className={getFadeClass(folded)}>
          {label}
        </span>
      </button>
      {measured && (
        <ContextMenu
          items={items}
          anchor={measured.anchor}
          ariaLabel={label}
          width={MENU_WIDTH}
          placement="above-start"
          returnFocusTo={measured.trigger}
          onClose={close}
        />
      )}
    </>
  )
}

export default HelpMenu
