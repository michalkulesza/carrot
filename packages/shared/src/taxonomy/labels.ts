import { EXCLUSIVE_NONE_SLUG } from './constants'
import type { RecipeTaxonomy, TaxonomyGroup } from './types'

type Translate = (key: string, options?: Record<string, unknown>) => string

export const taxonomyLabel = (t: Translate, group: TaxonomyGroup, slug: string): string =>
  t(`taxonomy.${group}.${slug}`)

export const groupLabel = (t: Translate, group: TaxonomyGroup): string => t(`taxonomy.group.${group}`)

export const pillLabel = (
  t: Translate,
  group: TaxonomyGroup,
  selected: readonly string[]
): { joined: string; counted: string } => ({
  joined: selected.map((slug) => taxonomyLabel(t, group, slug)).join(', '),
  counted: `${groupLabel(t, group)} · ${selected.length}`,
})

export interface TaxonomyEntry {
  group: Exclude<TaxonomyGroup, 'time'>
  slug: string
}

const DISPLAY_GROUPS = ['meal', 'diet', 'protein', 'carb', 'cuisine', 'method'] as const

export const taxonomyEntries = (taxonomy: RecipeTaxonomy): TaxonomyEntry[] => {
  const entries: TaxonomyEntry[] = []
  if (taxonomy.dish_type) entries.push({ group: 'dishType', slug: taxonomy.dish_type })

  for (const group of DISPLAY_GROUPS) {
    for (const slug of taxonomy[group]) {
      if (slug !== EXCLUSIVE_NONE_SLUG) entries.push({ group, slug })
    }
  }

  return entries
}
