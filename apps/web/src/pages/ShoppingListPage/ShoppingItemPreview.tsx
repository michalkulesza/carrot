import type { ShoppingListItem } from '@carrot/shared/types'
import { AISLE_STYLES } from './aisles'
import { useItemDisplay } from './useItemDisplay'

// The floating copy of a row shown by the drag overlay while an item is
// being moved between aisles.
const ShoppingItemPreview = ({ item }: { item: ShoppingListItem }) => {
  const style = AISLE_STYLES[item.category]
  const { amount, name } = useItemDisplay(item)

  return (
    <div className="flex cursor-grabbing items-center gap-3 rounded-xl border border-line bg-surface-raised px-3 py-3 shadow-drag md:py-2.5">
      <span
        className="h-6 w-6 shrink-0 rounded-full border-2 bg-surface-raised md:h-5 md:w-5"
        style={{ borderColor: style.dot }}
      />
      <span className="min-w-0 flex-1 truncate text-body text-ink">
        {amount && <b className="font-extrabold">{amount} </b>}
        {name}
      </span>
    </div>
  )
}

export default ShoppingItemPreview
