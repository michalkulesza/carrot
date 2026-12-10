import { motion, useReducedMotion } from 'framer-motion'
import { X } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import NetworkImage from '../../../components/NetworkImage'
import { proxyUrl } from '../../../utils/imageUtils'
import { PREVIEW_LAYOUT } from './helpers'

const MAX_HERO_TAGS = 2

interface PreviewHeroProps {
  recipe: RecipeOut
  onClose: () => void
}

const PreviewHero = ({ recipe, onClose }: PreviewHeroProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const tags = taxonomyEntries(recipe.taxonomy).slice(0, MAX_HERO_TAGS)
  const photo = proxyUrl(recipe.thumbnail_url)

  return (
    <div className="relative h-[270px] shrink-0 overflow-hidden rounded-[24px] bg-control">
      <motion.div
        key={recipe.id}
        className="absolute inset-0 flex items-center justify-center"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          duration: PREVIEW_LAYOUT.widthSeconds,
          ease: PREVIEW_LAYOUT.ease,
        }}
      >
        {photo ? (
          <NetworkImage
            src={photo}
            alt={recipe.title}
            className="h-full w-full"
          />
        ) : (
          <span className="text-6xl text-ink-placeholder" aria-hidden="true">
            🍽
          </span>
        )}
      </motion.div>
      {tags.length > 0 && (
        <div className="absolute left-3.5 top-3.5 flex gap-1.5">
          {tags.map((entry) => (
            <span
              key={`${entry.group}:${entry.slug}`}
              className="rounded-full bg-surface-raised/75 px-[11px] py-[5px] text-[12.5px] font-[650] text-ink-body backdrop-blur-[10px]"
            >
              {taxonomyLabel(t, entry.group, entry.slug)}
            </span>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label={t('preview.close')}
        className="absolute right-3.5 top-3.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface-raised/75 text-ink backdrop-blur-[10px] transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
      >
        <X size={14} strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  )
}

export default PreviewHero
