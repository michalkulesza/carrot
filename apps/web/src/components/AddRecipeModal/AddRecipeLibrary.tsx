import { useRef, useState, type ReactNode, type Ref } from 'react'
import { Search } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { FIELD_FOCUS_RING } from '../../utils/focusRing'
import type { RecipeOut } from '@carrot/shared/types'
import { foldForSearch } from '@carrot/shared/utils/searchFold'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'
import SearchClearButton from '../SearchClearButton'
import AddRecipeLibrarySkeleton from './AddRecipeLibrarySkeleton'

interface AddRecipeLibraryProps {
  /** Recipes not yet in the active household. */
  recipes: RecipeOut[]
  /** All of the user's recipes, linked or not. */
  totalCount: number
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  householdName?: string | null
  linking: boolean
  onLink: (recipe: RecipeOut) => void
  /** Root element, focusable so callers can move keyboard focus here. */
  sectionRef?: Ref<HTMLDivElement>
}

const MUTED_TEXT_CLASS = 'px-3 py-2 text-sm text-ink-tertiary'

const AddRecipeLibrary = ({
  recipes,
  totalCount,
  isLoading,
  isError,
  onRetry,
  householdName,
  linking,
  onLink,
  sectionRef,
}: AddRecipeLibraryProps) => {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  let status: ReactNode = null
  if (isError) {
    status = (
      <p className={MUTED_TEXT_CLASS}>
        {t('addRecipe.libraryError')}{' '}
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer rounded font-semibold text-action-ink transition-colors motion-reduce:transition-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong"
        >
          {t('common.tryAgain')}
        </button>
      </p>
    )
  } else if (totalCount === 0) {
    status = <p className={MUTED_TEXT_CLASS}>{t('addRecipe.libraryEmpty')}</p>
  } else if (recipes.length === 0) {
    status = (
      <p className={MUTED_TEXT_CLASS}>
        {householdName
          ? t('addRecipe.libraryAllHere', { household: householdName })
          : t('addRecipe.libraryAllHereNoName')}
      </p>
    )
  }

  const filtered = recipes.filter((r) =>
    foldForSearch(r.title).includes(foldForSearch(search))
  )

  return (
    <div
      ref={sectionRef}
      tabIndex={-1}
      aria-label={t('addRecipe.fromPersonalLibrary')}
      role="group"
      className="flex flex-col gap-2 border-t border-line pt-4 focus:outline-none"
    >
      <p className="text-xs font-bold uppercase tracking-[0.07em] text-ink-tertiary">
        {t('addRecipe.fromPersonalLibrary')}
      </p>
      {isLoading ? (
        <AddRecipeLibrarySkeleton />
      ) : (
        <div role="status" className="empty:hidden">
          {status}
        </div>
      )}
      {!isLoading && !status && (
        <>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 shrink-0 -translate-y-1/2 text-ink-tertiary"
            />
            <input
              ref={searchRef}
              type="text"
              placeholder={t('recipes.searchPlaceholder')}
              aria-label={t('recipes.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`w-full rounded-lg bg-surface-raised ring-1 ring-inset ring-input-border py-1.5 pl-9 pr-11 text-input md:text-sm ${FIELD_FOCUS_RING}`}
            />
            {search !== '' && (
              <SearchClearButton
                inputRef={searchRef}
                onClear={() => setSearch('')}
              />
            )}
          </div>
          <ul className="flex max-h-44 flex-col gap-0.5 overflow-y-auto">
            {filtered.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={linking}
                  onClick={() => onLink(r)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm cursor-pointer transition-colors motion-reduce:transition-none enabled:hover:bg-control focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fill-strong disabled:cursor-default disabled:opacity-50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {r.thumbnail_url && (
                      <NetworkImage
                        src={proxyUrl(r.thumbnail_url)!}
                        size="thumb"
                        alt=""
                        className="h-8 w-8 shrink-0 rounded"
                      />
                    )}
                    <span className="truncate font-medium">{r.title}</span>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-action-ink">
                    {t('common.add')}
                  </span>
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-3 py-2 text-sm text-ink-tertiary">
                {t('recipes.noResults')}
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  )
}

export default AddRecipeLibrary
