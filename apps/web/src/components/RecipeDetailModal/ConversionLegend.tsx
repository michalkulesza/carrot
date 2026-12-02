import { useTranslation } from 'react-i18next'
import { CONVERSION_APPROX_CLASS, CONVERSION_BOX_CLASS } from './helpers'

interface ConversionLegendProps {
  unitSystem: string
  className?: string
}

const ConversionLegend = ({
  unitSystem,
  className = '',
}: ConversionLegendProps) => {
  const { t } = useTranslation()
  const toUs = unitSystem === 'imperial'
  const sampleUnit = toUs ? 'oz' : 'g'
  const label = t(toUs ? 'conversion.legendUs' : 'conversion.legendMetric')

  return (
    <p
      className={`flex items-center gap-2 text-xs font-semibold text-ink-subtle dark:text-zinc-400 ${className}`}
    >
      <span className={CONVERSION_BOX_CLASS} aria-hidden="true">
        <span className={CONVERSION_APPROX_CLASS}>≈</span>
        {sampleUnit}
      </span>
      {label}
    </p>
  )
}

export default ConversionLegend
