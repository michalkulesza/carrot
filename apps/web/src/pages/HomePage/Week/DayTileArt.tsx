import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import NetworkImage from '../../../components/NetworkImage'
import { proxyUrl } from '../../../utils/imageUtils'
import { entryTitle } from '../../MealPlanPage/dishEntry'

interface DayTileArtProps {
  entry: MealPlanEntry | null
}

const AREA = 'h-16 w-full rounded-xl'

/** The 64px image area: photo, striped first-letter tile for a quick meal, or the free-day box. */
const DayTileArt = ({ entry }: DayTileArtProps) => {
  const { t } = useTranslation()

  if (!entry) {
    return (
      <span
        aria-hidden="true"
        className={`flex items-center justify-center border-2 border-dashed border-line-strong text-meta font-bold text-action-ink ${AREA}`}
      >
        + {t('webHome.week.plan')}
      </span>
    )
  }
  if (entry.recipe) {
    return (
      <NetworkImage
        src={proxyUrl(entry.recipe.thumbnail_url)}
        alt=""
        className={AREA}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center bg-[repeating-linear-gradient(135deg,var(--color-control)_0_6px,var(--color-control-hover)_6px_12px)] text-4xl font-extrabold uppercase text-ink-secondary ${AREA}`}
    >
      {entryTitle(entry).charAt(0)}
    </span>
  )
}

export default DayTileArt
