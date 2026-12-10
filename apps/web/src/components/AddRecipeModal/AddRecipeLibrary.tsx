import { useState } from 'react'
import { Search } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'

interface AddRecipeLibraryProps {
  recipes: RecipeOut[]
  linking: boolean
  onLink: (recipe: RecipeOut) => void
}

const AddRecipeLibrary = ({
  recipes,
  linking,
  onLink,
}: AddRecipeLibraryProps) => {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')

  if (recipes.length === 0) return null

  const filtered = recipes.filter((r) =>
    r.title.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-xs font-bold uppercase tracking-[0.07em] text-ink-tertiary">
        {t('addRecipe.fromPersonalLibrary')}
      </p>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 shrink-0 -translate-y-1/2 text-ink-tertiary" />
        <input
          type="text"
          placeholder={t('recipes.searchPlaceholder')}
          aria-label={t('recipes.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg bg-surface-raised py-1.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-action/30"
        />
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
    </div>
  )
}

export default AddRecipeLibrary
