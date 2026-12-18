import { useTranslation } from 'react-i18next'
import {
  DESKTOP_QUERY,
  useMediaQuery,
} from '../../../components/Auth/FeatureOrbit/useMediaQuery'
import PageHeaderSkeleton from '../../../components/PageHeaderSkeleton'
import ContextMenuIcon from '../../../components/ContextMenu/ContextMenuIcon'
import BuyAgainCardSkeleton from '../BuyAgainCardSkeleton'
import DesktopSkeleton from '../DesktopSkeleton'
import MealsCardSkeleton from '../MealsCardSkeleton'
import PhoneSkeleton from '../PhoneSkeleton'

const ICON_PRINT =
  'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z'
const ICON_MORE = 'M12 12h.01M19 12h.01M5 12h.01'
const HEADER_BUTTON_CLASS =
  'flex h-10.5 w-10.5 items-center justify-center rounded-thumb bg-surface-raised text-ink ring-1 ring-inset ring-line'

const DesktopPageSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="mx-auto flex max-w-page flex-col gap-5 px-7 pb-10 pt-6 text-ink">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="text-display font-extrabold tracking-display text-ink">
          {t('shoppingList.title')}
        </p>
        <div className="flex-1" />
        <span className={`${HEADER_BUTTON_CLASS} opacity-50`}>
          <ContextMenuIcon path={ICON_PRINT} size={19} />
        </span>
        <span className={HEADER_BUTTON_CLASS}>
          <ContextMenuIcon path={ICON_MORE} size={19} />
        </span>
      </div>
      <div className="flex items-start gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <DesktopSkeleton />
        </div>
        <div className="flex w-rail shrink-0 flex-col gap-4">
          <MealsCardSkeleton />
          <BuyAgainCardSkeleton />
        </div>
      </div>
    </div>
  )
}

/** The whole shopping list page before its code and data arrive. Decorative; switches layout like the page. */
const ShoppingListPageSkeleton = () => {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  if (isDesktop) return <DesktopPageSkeleton />

  return (
    <>
      <PageHeaderSkeleton title={t('shoppingList.title')} />
      <div className="mx-auto max-w-wide pb-37.5 text-ink md:pb-7">
        <PhoneSkeleton />
      </div>
    </>
  )
}

export default ShoppingListPageSkeleton
