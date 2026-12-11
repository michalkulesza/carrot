import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface SectionLabelProps {
  children: ReactNode
  ai?: boolean
}

const SectionLabel = ({ children, ai = false }: SectionLabelProps) => {
  const { t } = useTranslation()

  return (
    <h3 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[.08em] text-ink-tertiary">
      {children}
      {ai && (
        <span className="text-action-ink" title={t('mealPlan.panel.aiHint')}>
          ✦ {t('mealPlan.panel.ai')}
        </span>
      )}
    </h3>
  )
}

export default SectionLabel
