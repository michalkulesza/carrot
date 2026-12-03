import { useCallback, useMemo, useState } from 'react'
import { analytics } from '@carrot/shared/analytics'
import type { RecipeOut } from '@carrot/shared/types'
import { applySortRows, type Sort, type SortField } from './helpers'

export const useRecipesSort = (recipes: RecipeOut[]) => {
  const [sort, setSort] = useState<Sort>({ field: 'created_at', dir: 'desc' })

  const toggleSort = useCallback(
    (field: SortField) => {
      const defaultDir = field === 'created_at' ? 'desc' : 'asc'
      const toggledDir = sort?.dir === 'asc' ? 'desc' : 'asc'
      const dir = sort?.field === field ? toggledDir : defaultDir

      setSort({ field, dir })
      analytics.track('browse_sort_changed', { sort: `${field}_${dir}` })
    },
    [sort]
  )

  const displayed = useMemo(() => applySortRows(recipes, sort), [recipes, sort])

  return { sort, displayed, toggleSort }
}
