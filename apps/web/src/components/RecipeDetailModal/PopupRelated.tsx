import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'
import Skeleton from '../Skeleton'
import SkeletonRegion from '../Skeleton/SkeletonRegion'
import SkeletonText from '../Skeleton/SkeletonText'

interface PopupRelatedItem {
  id: string
  title: string
  thumbnail_url: string | null
}

interface PopupRelatedProps {
  items: PopupRelatedItem[]
  onOpen: (id: string) => void
  onLink: () => void
  linkButtonRef?: Ref<HTMLButtonElement>
  desktop: boolean
  /** The linked recipes are still loading: show tile placeholders instead of an empty row. */
  loading?: boolean
}

const PLACEHOLDER_TILES = 2

const PopupRelated = ({
  items,
  onOpen,
  onLink,
  linkButtonRef,
  desktop,
  loading = false,
}: PopupRelatedProps) => {
  const { t } = useTranslation()
  const tile = desktop ? 'w-23' : 'w-27.5'
  const image = desktop ? 'h-17 rounded-field' : 'h-20 rounded-xl'

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-xs font-bold uppercase tracking-[0.07em] text-ink-tertiary">
        {t('relatedRecipes.title')}
      </h2>
      {loading ? (
        <SkeletonRegion
          className={`flex overflow-x-auto ${desktop ? 'gap-2' : 'gap-2.5'}`}
        >
          {Array.from({ length: PLACEHOLDER_TILES }, (_, index) => (
            <div
              key={index}
              className={`flex shrink-0 flex-col gap-1.5 ${tile}`}
            >
              <Skeleton className={`${image} w-full`} />
              <SkeletonText
                className={desktop ? 'text-xs leading-tight' : 'text-meta'}
                width="w-4/5"
              />
            </div>
          ))}
          <Skeleton
            className={`shrink-0 ${tile} ${desktop ? 'h-17 rounded-field' : 'h-20 rounded-xl'}`}
          />
        </SkeletonRegion>
      ) : (
        <div
          className={`flex overflow-x-auto ${desktop ? 'gap-2' : 'gap-2.5'}`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className={`flex shrink-0 cursor-pointer flex-col gap-1.5 text-left transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none ${tile}`}
            >
              <NetworkImage
                src={proxyUrl(item.thumbnail_url)}
                alt=""
                size="thumb"
                sizes={desktop ? '92px' : '110px'}
                className={`${image} w-full bg-control`}
              />
              <span
                className={`font-bold ${desktop ? 'text-xs leading-tight' : 'text-meta'}`}
              >
                {item.title}
              </span>
            </button>
          ))}
          <button
            ref={linkButtonRef}
            type="button"
            onClick={onLink}
            className={`flex shrink-0 items-center justify-center border-[1.5px] border-dashed border-line cursor-pointer font-extrabold text-action-ink transition-colors hover:bg-action-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none ${tile} ${
              desktop
                ? 'h-17 rounded-field text-meta'
                : 'h-20 rounded-xl text-sm'
            }`}
          >
            {t('recipes.linkRecipe')}
          </button>
        </div>
      )}
    </div>
  )
}

export default PopupRelated
