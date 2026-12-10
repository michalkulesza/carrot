import { useMemo } from 'react'
import { X } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { ModalContainer, ModalDialog } from '@heroui/react'
import type { RecipeOut } from '@carrot/shared/types'
import {
  facetCounts,
  PILL_GROUP_ORDER,
  selectedSlugsFor,
  type BrowseFilterState,
  type SortDirection,
  type SortKey,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import Modal from '../../../components/AnimatedModal'
import FilterGroupSection from './FilterGroupSection'
import SortSection from './SortSection'

interface SortFilterCardProps {
  isOpen: boolean
  recipes: RecipeOut[]
  filters: BrowseFilterState
  activeFilterCount: number
  shownCount: number
  sort: SortKey
  direction: SortDirection
  onClose: () => void
  onSort: (sort: SortKey) => void
  onToggleFilter: (group: TaxonomyGroup, slug: string) => void
  onClearAll: () => void
}

const SortFilterCard = ({
  isOpen,
  recipes,
  filters,
  activeFilterCount,
  shownCount,
  sort,
  direction,
  onClose,
  onSort,
  onToggleFilter,
  onClearAll,
}: SortFilterCardProps) => {
  const { t } = useTranslation()
  const counts = useMemo(
    () => (isOpen ? facetCounts(recipes, filters) : null),
    [isOpen, recipes, filters]
  )

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <ModalContainer
        scroll="inside"
        className="!ml-auto !w-full !flex-none sm:!w-[420px] !p-3 sm:!p-4"
      >
        <ModalDialog
          aria-label={t('recipes.sortFilter')}
          className="relative flex !h-full !max-h-none !w-full !max-w-none flex-col !rounded-[28px] !bg-dialog-from/90 !p-0 !shadow-dialog backdrop-blur-xl"
        >
          <div className="flex shrink-0 items-center justify-between px-6 pb-3 pt-5">
            <div className="flex items-baseline gap-2">
              <h2 className="text-lg font-bold text-ink">
                {t('recipes.sortFilter')}
              </h2>
              {activeFilterCount > 0 && (
                <span className="text-sm font-semibold text-action-ink">
                  {t('recipes.activeCount', { count: activeFilterCount })}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-control text-ink-secondary cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <X size={16} aria-hidden={true} />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-2">
            <SortSection sort={sort} direction={direction} onSort={onSort} />
            {counts &&
              PILL_GROUP_ORDER.map((group) => (
                <FilterGroupSection
                  key={group}
                  group={group}
                  selected={selectedSlugsFor(filters, group)}
                  counts={counts[group]}
                  onToggle={onToggleFilter}
                />
              ))}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-divider px-6 py-4">
            <button
              type="button"
              onClick={onClearAll}
              disabled={activeFilterCount === 0}
              className="rounded-full px-2 py-1 text-sm font-bold text-action-ink cursor-pointer transition-colors motion-reduce:transition-none enabled:hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:cursor-default disabled:opacity-40"
            >
              {t('recipes.clearAll')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 items-center justify-center whitespace-nowrap rounded-[13px] bg-fill-strong px-[18px] text-[15px] font-semibold text-fill-strong-ink shadow-fill-strong cursor-pointer transition-opacity motion-reduce:transition-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong"
            >
              {t('browse.showRecipes', { count: shownCount })}
            </button>
          </div>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default SortFilterCard
