import { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import type { RecipeActions } from '../RecipeActions/useRecipeActions'
import { shouldClearOnEscape } from './helpers'
import { useDebouncedAnnounce } from '../useDebouncedAnnounce'
import BulkBarButton from './BulkBarButton'
import BulkMoveButton from './BulkMoveButton'

// Icon paths from the "App - Menu" / M2 design (24x24 stroke icons).
const PLAN_ICON_PATH = 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'
const LIST_ICON_PATH = 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01'
const DELETE_ICON_PATH = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'
const CLOSE_ICON_PATH = 'M6 6l12 12M18 6L6 18'

interface BulkBarProps {
  active: boolean
  /** The recipe preview is open: it closes on Escape before the selection is cleared. */
  previewOpen: boolean
  bulk: RecipeActions['bulk']
}

const SELECT_ALL_CLASS =
  'ml-1.5 cursor-pointer rounded-md font-medium text-tonight-muted transition-colors motion-reduce:transition-none hover:text-tonight-ink focus-visible:text-tonight-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:hover:text-tonight-muted'
const CLOSE_CLASS =
  'ml-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[11px] bg-tonight-ink/10 transition-colors motion-reduce:transition-none hover:bg-tonight-ink/20 focus-visible:bg-tonight-ink/20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action'

// Floating bar for the multi-selected recipes (M2). Escape clears the selection.
const BulkBar = ({ active, previewOpen, bulk }: BulkBarProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const { clear } = bulk

  useEffect(() => {
    if (!active) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldClearOnEscape(e, document, previewOpen)) clear()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [active, clear, previewOpen])

  useDebouncedAnnounce(
    active && bulk.count > 0
      ? t('recipes.selectedCount', { count: bulk.count })
      : null
  )

  const disabled = bulk.busy || bulk.count === 0

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="bulk-bar"
          role="toolbar"
          aria-label={t('recipes.bulkActions')}
          initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
          transition={{ duration: reduceMotion ? 0 : 0.18 }}
          className="absolute bottom-7 left-1/2 z-sticky flex min-h-15 w-max min-w-[min(28rem,calc(100%-3rem))] max-w-[calc(100%-3rem)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-card bg-tonight py-0 pl-5 pr-2.5 text-tonight-ink shadow-bulk-bar"
        >
          <span className="flex-1 whitespace-nowrap text-body font-bold">
            {t('recipes.selectedCount', { count: bulk.count })}
            {bulk.count < bulk.total && (
              <button
                type="button"
                onClick={bulk.selectAll}
                disabled={bulk.busy}
                className={SELECT_ALL_CLASS}
              >
                {t('recipes.selectAllCount', { count: bulk.total })}
              </button>
            )}
          </span>
          <BulkBarButton
            label={t('recipes.plan')}
            iconPath={PLAN_ICON_PATH}
            disabled={disabled}
            onClick={bulk.plan}
          />
          <BulkBarButton
            label={t('recipes.bulkAddToList')}
            iconPath={LIST_ICON_PATH}
            disabled={disabled}
            onClick={bulk.addToList}
          />
          {bulk.canMove && (
            <BulkMoveButton items={bulk.moveItems} disabled={disabled} />
          )}
          <BulkBarButton
            label={t('common.delete')}
            iconPath={DELETE_ICON_PATH}
            disabled={disabled}
            destructive
            onClick={bulk.remove}
          />
          <button
            type="button"
            onClick={clear}
            aria-label={t('recipes.clearSelection')}
            className={CLOSE_CLASS}
          >
            <ContextMenuIcon path={CLOSE_ICON_PATH} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default BulkBar
