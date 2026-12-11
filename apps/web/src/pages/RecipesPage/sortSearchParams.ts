import {
  DEFAULT_SORT,
  SORT_KEYS,
  defaultDirection,
  type SortDirection,
  type SortKey,
} from '@carrot/shared/taxonomy'

const SORT_PARAM = 'sort'
const DIRECTION_PARAM = 'dir'

export const parseSort = (
  params: URLSearchParams
): { sort: SortKey; direction: SortDirection } => {
  const requested = params.get(SORT_PARAM)
  const sort = SORT_KEYS.find((key) => key === requested) ?? DEFAULT_SORT
  const dir = params.get(DIRECTION_PARAM)
  const direction =
    dir === 'asc' || dir === 'desc' ? dir : defaultDirection(sort)

  return { sort, direction }
}

/** Writes the sort into `params`, omitting values that equal the defaults. */
export const applySort = (
  params: URLSearchParams,
  sort: SortKey,
  direction: SortDirection
) => {
  if (sort === DEFAULT_SORT) params.delete(SORT_PARAM)
  else params.set(SORT_PARAM, sort)
  if (direction === defaultDirection(sort)) params.delete(DIRECTION_PARAM)
  else params.set(DIRECTION_PARAM, direction)
}
