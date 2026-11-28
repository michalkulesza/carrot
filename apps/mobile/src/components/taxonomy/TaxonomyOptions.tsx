import { memo, type ComponentType } from 'react'
import type { TaxonomyGroup } from '@carrot/shared/taxonomy'
import TaxonomyChecklist from './TaxonomyChecklist'
import TaxonomyChips from './TaxonomyChips'
import TaxonomyLadder from './TaxonomyLadder'
import TaxonomyTiles from './TaxonomyTiles'
import type { TaxonomyOptionsProps } from './optionShared'

const LAYOUTS: Record<TaxonomyGroup, ComponentType<TaxonomyOptionsProps>> = {
  dishType: TaxonomyChips,
  meal: TaxonomyTiles,
  method: TaxonomyTiles,
  time: TaxonomyLadder,
  diet: TaxonomyChips,
  cuisine: TaxonomyChips,
  protein: TaxonomyChecklist,
  carb: TaxonomyChecklist,
}

const TaxonomyOptions = (props: TaxonomyOptionsProps) => {
  const Layout = LAYOUTS[props.group]

  return <Layout {...props} />
}

export default memo(TaxonomyOptions)
