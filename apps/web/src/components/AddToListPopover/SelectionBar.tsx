import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../utils/focusRing'
import CheckBox from './CheckBox'

interface SelectionBarProps {
  selected: number
  total: number
  onSelectAll: () => void
  onSelectNone: () => void
}

const LINK = `inline-flex min-h-6 cursor-pointer items-center rounded px-1 text-[13px] font-[650] text-action-ink transition-colors hover:text-ink motion-reduce:transition-none ${FOCUS_RING}`

const SelectionBar = ({
  selected,
  total,
  onSelectAll,
  onSelectNone,
}: SelectionBarProps) => {
  const { t } = useTranslation()
  const handleToggleAll = () => (selected > 0 ? onSelectNone() : onSelectAll())

  return (
    <div className="flex items-center gap-2.5 px-1 py-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={
          selected === 0 ? false : selected === total ? true : 'mixed'
        }
        aria-label={t('addToList.selectedCount', { selected, total })}
        onClick={handleToggleAll}
        className={`cursor-pointer rounded-md ${FOCUS_RING}`}
      >
        <CheckBox checked={selected > 0} mixed={selected < total} />
      </button>
      <b className="flex-1 text-sm text-ink">
        {t('addToList.selectedCount', { selected, total })}
      </b>
      <button type="button" onClick={onSelectAll} className={LINK}>
        {t('addToList.selectAll')}
      </button>
      <span aria-hidden="true" className="text-[13px] text-ink-placeholder">
        ·
      </span>
      <button type="button" onClick={onSelectNone} className={LINK}>
        {t('addToList.none')}
      </button>
    </div>
  )
}

export default SelectionBar
