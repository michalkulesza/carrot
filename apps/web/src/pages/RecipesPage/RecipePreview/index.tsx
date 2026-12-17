import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import RegionErrorBoundary from '../../../components/RegionErrorBoundary'
import type { RecipesView } from '../viewStorage'
import { PREVIEW_LAYOUT } from './helpers'
import PreviewBody from './PreviewBody'

interface RecipePreviewProps {
  recipeId: string
  initialRecipe?: RecipeOut
  view: RecipesView
  onClose: () => void
  onDeleted?: () => void
}

/**
 * Right-hand panel (R4). Render it inside `<AnimatePresence>` in a flex row next to the list: it grows
 * from zero width to fill what the list leaves free, and its content slides in from the right.
 */
const RecipePreview = ({
  recipeId,
  initialRecipe,
  view,
  onClose,
  onDeleted,
}: RecipePreviewProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const panelRef = useRef<HTMLElement>(null)
  const { ease, widthSeconds, fadeSeconds, fadeDelaySeconds, slideOffsetPx } =
    PREVIEW_LAYOUT
  const slide = reduceMotion ? 0 : slideOffsetPx
  const duration = reduceMotion ? 0 : widthSeconds
  const fade = reduceMotion ? 0 : fadeSeconds

  // Opening from a grid card unmounts that card, which drops focus to <body>: bring it to the panel.
  useEffect(() => {
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    panelRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.aside
      ref={panelRef}
      tabIndex={-1}
      data-recipe-preview=""
      aria-label={t('preview.panelLabel')}
      className="h-full min-w-0 basis-0 overflow-hidden border-l focus:outline-none border-line bg-surface-page"
      initial={{ flexGrow: 0 }}
      animate={{ flexGrow: 1 }}
      exit={{ flexGrow: 0 }}
      transition={{ duration, ease }}
    >
      <motion.div
        className="h-full overflow-y-auto"
        initial={{ opacity: 0, x: slide }}
        animate={{
          opacity: 1,
          x: 0,
          transition: {
            opacity: {
              duration: fade,
              delay: reduceMotion ? 0 : fadeDelaySeconds,
            },
            x: { duration, ease },
          },
        }}
        exit={{
          opacity: 0,
          x: slide,
          transition: { opacity: { duration: fade }, x: { duration, ease } },
        }}
      >
        <div
          style={{ minWidth: PREVIEW_LAYOUT.contentMinWidthPx }}
          className="flex flex-col gap-4 px-6.5 py-5.5"
        >
          <RegionErrorBoundary region="recipePreview">
            <PreviewBody
              recipeId={recipeId}
              initialRecipe={initialRecipe}
              view={view}
              onClose={onClose}
              onDeleted={onDeleted}
            />
          </RegionErrorBoundary>
        </div>
      </motion.div>
    </motion.aside>
  )
}

export default RecipePreview
