import { BAR_LIST, BAR_ROW, BAR_TRACK } from './insightsStyles'

export interface BarItem {
  key: string
  label: string
  count: number
}

interface BarListProps {
  items: readonly BarItem[]
  fillClass: string
}

const BarList = ({ items, fillClass }: BarListProps) => {
  const max = Math.max(1, ...items.map((item) => item.count))

  return (
    <ul className={BAR_LIST}>
      {items.map((item) => (
        <li key={item.key}>
          <div className={BAR_ROW}>
            <span className="truncate text-meta text-ink-body">
              {item.label}
            </span>
            <span className={`overflow-hidden bg-row-active ${BAR_TRACK}`}>
              <span
                className={`block h-full rounded-[5px] ${fillClass}`}
                style={{ width: `${(item.count / max) * 100}%` }}
              />
            </span>
            <span className="text-right text-xs font-bold text-ink">
              {item.count}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default BarList
