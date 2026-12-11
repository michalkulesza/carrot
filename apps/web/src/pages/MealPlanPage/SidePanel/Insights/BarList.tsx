export interface BarItem {
  key: string
  label: string
  count: number
  note?: string
}

interface BarListProps {
  items: readonly BarItem[]
  fillClass: string
}

const BarList = ({ items, fillClass }: BarListProps) => {
  const max = Math.max(1, ...items.map((item) => item.count))

  return (
    <ul className="mt-2.5 flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.key}>
          <div className="grid grid-cols-[92px_1fr_26px] items-center gap-2">
            <span className="truncate text-[13px] text-ink-body">
              {item.label}
            </span>
            <span className="h-2.5 overflow-hidden rounded-[5px] bg-bar-track">
              <span
                className={`block h-full rounded-[5px] ${fillClass}`}
                style={{ width: `${(item.count / max) * 100}%` }}
              />
            </span>
            <span className="text-right text-[12.5px] font-bold text-ink">
              {item.count}
            </span>
          </div>
          {item.note && (
            <p className="mt-0.5 pl-[100px] text-[11.5px] text-ink-tertiary">
              {item.note}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}

export default BarList
