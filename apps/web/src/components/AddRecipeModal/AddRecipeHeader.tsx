import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseIcon } from './ImportIcons'

interface AddRecipeHeaderProps {
  title: string
  subtitle?: string
  leading?: ReactNode
  onClose: () => void
}

const AddRecipeHeader = ({
  title,
  subtitle,
  leading,
  onClose,
}: AddRecipeHeaderProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex items-start gap-3">
      {leading}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-[22px] font-bold leading-7 text-ink">{title}</h2>
        {subtitle && <p className="text-sm text-ink-secondary">{subtitle}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.close')}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-control text-ink-body cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-fill-strong"
      >
        <CloseIcon size={12} strokeWidth={2.4} />
      </button>
    </div>
  )
}

export default AddRecipeHeader
