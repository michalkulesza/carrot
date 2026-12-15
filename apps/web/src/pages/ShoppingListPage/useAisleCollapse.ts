import { useCallback, useState } from 'react'
import type { ShoppingCategory } from '@carrot/shared/types'

const STORAGE_KEY = 'shopping.collapsedAisles'

const readCollapsed = (): ShoppingCategory[] => {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? '[]'
    )

    return Array.isArray(parsed)
      ? parsed.filter(
          (value): value is ShoppingCategory => typeof value === 'string'
        )
      : []
  } catch {
    return []
  }
}

/** Which aisle cards are collapsed, remembered per browser. */
export const useAisleCollapse = () => {
  const [collapsed, setCollapsed] = useState<ShoppingCategory[]>(readCollapsed)

  const toggle = useCallback((category: ShoppingCategory) => {
    setCollapsed((current) => {
      const next = current.includes(category)
        ? current.filter((value) => value !== category)
        : [...current, category]
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Private mode / full storage: the choice just won't persist.
      }

      return next
    })
  }, [])

  return {
    isCollapsed: (category: ShoppingCategory) => collapsed.includes(category),
    toggle,
  }
}
