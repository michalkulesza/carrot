import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Button } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { analytics } from '@carrot/shared/analytics'
import { useApiClient } from '@carrot/shared/api/context'
import {
  getErrorStatus,
  isAiConsentRequiredError,
} from '@carrot/shared/api/errors'
import { substituteQueryOptions } from '@carrot/shared/api/substituteQuery'
import type { AllergenFlag } from '@carrot/shared/types'
import {
  allergenShortLabel,
  matchedAllergens,
} from '@carrot/shared/utils/allergenKeys'
import PopupSurface from '../PopupSurface'

const NOT_FOUND = 404

interface AllergenSwapPopoverProps {
  flag: AllergenFlag
  activeAllergens: string[]
  recipeId: string
  componentIndex: number
  ingredientIndex: number
  ingredientText: string
  onReplace: (substitute: string) => void
  onRestore: () => void
  pill?: boolean
}

const AllergenSwapPopover = ({
  flag,
  activeAllergens,
  recipeId,
  componentIndex,
  ingredientIndex,
  ingredientText,
  onReplace,
  onRestore,
  pill = false,
}: AllergenSwapPopoverProps) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const reduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  const [pos, setPos] = useState({ vertical: 0, right: 0 })
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const openedAtRef = useRef(0)

  const matched = matchedAllergens(flag, activeAllergens)
  const applied = flag.substitute_applied
  const substitute = useQuery({
    ...substituteQueryOptions(
      api,
      recipeId,
      { component: componentIndex, line: ingredientIndex, avoid: matched },
      ingredientText
    ),
    enabled: open && !applied,
  })
  const { errorUpdatedAt, error: substituteError } = substitute

  useEffect(() => {
    if (!errorUpdatedAt || errorUpdatedAt < openedAtRef.current) return
    analytics.track('allergen_substitute_failed', {
      reason: getErrorStatus(substituteError) === NOT_FOUND ? 'none' : 'error',
    })
  }, [errorUpdatedAt, substituteError])

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        btnRef.current &&
        !btnRef.current.contains(e.target as Node)
      )
        setOpen(false)
    }
    // Scrolling the page closes the popover; scrolling inside it must not.
    const handleScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      btnRef.current?.focus()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape, true)
    window.addEventListener('scroll', handleScroll, { capture: true })

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape, true)
      window.removeEventListener('scroll', handleScroll, { capture: true })
    }
  }, [open])

  const allergenNames = matched
    .map((allergen) => allergenShortLabel(t, 'allergens', allergen))
    .join(', ')
  const loading = substitute.isFetching && !substitute.data
  const failed = substitute.isError && !substitute.isFetching
  const noSubstitute = failed && getErrorStatus(substitute.error) === NOT_FOUND
  const aiConsentRequired = failed && isAiConsentRequiredError(substitute.error)

  // Close and hand focus back to the button, so it is not lost when the panel's own button unmounts.
  const closeAndRefocus = () => {
    setOpen(false)
    btnRef.current?.focus()
  }

  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true })
  }, [open])

  const handleOpen = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      const showAbove = r.top > window.innerHeight / 2
      setAbove(showAbove)
      setPos({
        vertical: showAbove ? window.innerHeight - r.top + 4 : r.bottom + 4,
        right: window.innerWidth - r.right,
      })
    }
    const opening = !open
    setOpen(opening)
    if (!opening) return

    openedAtRef.current = Date.now()
    analytics.track('allergen_swap_opened', {})
  }

  const panelStyle: React.CSSProperties = {
    position: 'fixed',
    right: pos.right,
    zIndex: 'var(--z-popup)',
    ...(above ? { bottom: pos.vertical } : { top: pos.vertical }),
  }

  const buttonTitle = applied
    ? t('recipes.substituteApplied')
    : t('recipes.containsNames', { allergens: allergenNames })

  const handleRestoreClick = () => {
    analytics.track('allergen_substitute_restored', {})
    onRestore()
    closeAndRefocus()
  }

  const handleReplaceClick = () => {
    if (!substitute.data) return
    analytics.track('allergen_substitute_applied', { auto: false })
    onReplace(substitute.data)
    closeAndRefocus()
  }

  const handleRetryClick = () => {
    openedAtRef.current = Date.now()
    void substitute.refetch()
  }

  const suggestion = substitute.data ? (
    <>
      <p className="text-ink-secondary mb-2">
        <Trans
          i18nKey="recipes.allergenSuggestion"
          values={{ allergens: allergenNames, substitute: substitute.data }}
          components={{ strong: <strong className="text-ink" /> }}
        />
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onPress={handleReplaceClick}>
          {t('recipes.replace')}
        </Button>
        <Button size="sm" variant="tertiary" onPress={closeAndRefocus}>
          {t('recipes.keepOriginal')}
        </Button>
      </div>
    </>
  ) : (
    <p className="text-ink-secondary" role="status">
      <Trans
        i18nKey="recipes.allergenContains"
        values={{ allergens: allergenNames }}
        components={{ strong: <strong className="text-ink" /> }}
      />{' '}
      {loading && t('recipes.swapLoading')}
      {noSubstitute && t('recipes.swapNone')}
      {aiConsentRequired && t('aiConsent.required')}
      {failed && !noSubstitute && !aiConsentRequired && (
        <>
          {t('recipes.swapError')}{' '}
          <Button size="sm" variant="secondary" onPress={handleRetryClick}>
            {t('recipes.swapRetry')}
          </Button>
        </>
      )}
    </p>
  )

  return (
    <motion.div
      className="shrink-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.16 }}
    >
      <button
        ref={btnRef}
        type="button"
        onClick={handleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={buttonTitle}
        className={
          pill
            ? `flex items-center rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${applied ? 'bg-success-tint text-success-ink' : 'bg-note text-allergen-ink'}`
            : `flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${
                applied
                  ? 'bg-success-tint border-success-check/50 text-success-ink hover:bg-success-tint'
                  : 'bg-allergen border-allergen-ink/40 text-allergen-ink hover:bg-allergen'
              }`
        }
        title={buttonTitle}
      >
        {applied ? (
          <span aria-hidden="true">✓</span>
        ) : pill ? (
          allergenNames.toLowerCase()
        ) : (
          <>
            <span aria-hidden="true">⚠</span> {allergenNames}
          </>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <PopupSurface
            ref={panelRef}
            role="dialog"
            aria-label={buttonTitle}
            tabIndex={-1}
            style={panelStyle}
            className="bg-surface-raised border border-line rounded-xl shadow-lg p-3 min-w-55 max-w-rail text-sm focus:outline-none"
          >
            {applied && flag.original_display ? (
              <>
                <p className="text-ink-secondary mb-2">
                  <Trans
                    i18nKey="recipes.allergenReplaced"
                    values={{
                      original: flag.original_display,
                      substitute: flag.substitute,
                      allergens: allergenNames,
                    }}
                    components={{ strong: <strong className="text-ink" /> }}
                  />
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={handleRestoreClick}
                >
                  {t('recipes.restoreOriginal')}
                </Button>
              </>
            ) : (
              suggestion
            )}
          </PopupSurface>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default AllergenSwapPopover
