import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import NetworkImage from '../../../components/NetworkImage'
import { proxyUrl } from '../../../utils/imageUtils'
import { entryTitle } from '../../MealPlanPage/dishEntry'
import { TILE_ART } from './dayTileStyles'

interface DayTileArtProps {
  entry: MealPlanEntry | null
}

const AREA = TILE_ART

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
        size="thumb"
        sizes="120px"
        className={AREA}
      />
    )
  }

  return (
    // The letter is painted from CSS so it is not part of the tile's visible text, which must be
    // contained in the button's name ("Thu 17: Pizza").
    <span
      aria-hidden="true"
      data-initial={entryTitle(entry).charAt(0)}
      className={`flex items-center justify-center bg-[repeating-linear-gradient(135deg,var(--color-control)_0_6px,var(--color-control-hover)_6px_12px)] text-display font-extrabold uppercase text-ink-secondary after:content-[attr(data-initial)] ${AREA}`}
    />
  )
}

export default DayTileArt
