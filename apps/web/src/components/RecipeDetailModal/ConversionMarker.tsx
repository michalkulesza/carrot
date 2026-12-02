import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Popover } from '@heroui/react'
import type { IngredientConversion } from '@carrot/shared/types'
import {
  formatConversionAmount,
  getConversionNoteKey,
} from '@carrot/shared/utils/unitConversions'
import { CONVERSION_APPROX_CLASS, CONVERSION_BOX_CLASS } from './helpers'

interface ConversionMarkerProps {
  conversion: IngredientConversion
  unitSystem: string
  showOriginal: boolean
  servingScale: number
  amount: string
  name: string
  className?: string
}

const ConversionMarker = ({
  conversion,
  unitSystem,
  showOriginal,
  servingScale,
  amount,
  name,
  className = '',
}: ConversionMarkerProps) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  const toUs = unitSystem === 'imperial'
  const originalAmount = formatConversionAmount(
    conversion.original_qty,
    conversion.original_unit,
    servingScale
  )
  const convertedAmount = formatConversionAmount(
    conversion.converted_qty,
    conversion.converted_unit,
    servingScale
  )
  const title = showOriginal
    ? t('conversion.titleOriginal')
    : t(toUs ? 'conversion.titleFromMetric' : 'conversion.titleFromUs')
  const convertedLabel = t(
    toUs ? 'conversion.convertedToUs' : 'conversion.convertedToMetric'
  )
  const note = t(getConversionNoteKey(conversion, toUs ? 'imperial' : 'metric'))
  const buttonLabel = showOriginal
    ? t('conversion.a11yOriginal', { original: originalAmount })
    : t('conversion.a11yConverted', { original: originalAmount })
  const handleClose = () => setOpen(false)

  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Popover.Trigger<'button'>
        render={(props) => (
          <button
            {...props}
            type="button"
            aria-label={buttonLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={`${CONVERSION_BOX_CLASS} cursor-pointer hover:bg-carrot-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-carrot-strong ${className}`}
          />
        )}
      >
        {showOriginal ? (
          originalAmount
        ) : (
          <>
            <span className={CONVERSION_APPROX_CLASS} aria-hidden="true">
              ≈
            </span>
            {amount}
          </>
        )}
      </Popover.Trigger>
      <Popover.Content placement="bottom start" offset={6}>
        <Popover.Dialog
          aria-label={t('conversion.sheetLabel')}
          className="flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-3 p-4 text-sm text-ink dark:text-zinc-100"
        >
          <h3 className="text-base font-extrabold">{title}</h3>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-subtle">
              {t('conversion.originalLabel')}
            </span>
            <span className="font-semibold">
              {originalAmount} {name}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-subtle">
              {convertedLabel}
            </span>
            <span className="font-semibold">
              <span className={CONVERSION_APPROX_CLASS} aria-hidden="true">
                ≈
              </span>{' '}
              {convertedAmount}
            </span>
          </div>
          <p className="text-ink-muted dark:text-zinc-400">{note}</p>
          <Button size="sm" variant="secondary" onPress={handleClose}>
            {t('conversion.done')}
          </Button>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}

export default ConversionMarker
