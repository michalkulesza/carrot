import type { ChangeEvent, FocusEventHandler } from 'react'
import { useTranslation } from 'react-i18next'
import { FIELD_FOCUS_RING } from '../../utils/focusRing'

interface PopupNotesProps {
  value: string
  onChange: (value: string) => void
  onBlur: FocusEventHandler<HTMLTextAreaElement>
  desktop: boolean
}

const PopupNotes = ({ value, onChange, onBlur, desktop }: PopupNotesProps) => {
  const { t } = useTranslation()

  return (
    <div className={`flex flex-col gap-2 ${desktop ? '' : 'pt-1.5'}`}>
      <label
        htmlFor="popup-notes"
        className="text-xs font-bold uppercase tracking-[0.07em] text-ink-tertiary"
      >
        {t('recipes.notes')}
      </label>
      <textarea
        id="popup-notes"
        value={value}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
          onChange(event.target.value)
        }
        onBlur={onBlur}
        placeholder={t('recipes.notesPlaceholder')}
        className={`w-full rounded-xl border border-input-border bg-surface-card text-ink placeholder:text-ink-tertiary ${FIELD_FOCUS_RING} ${
          desktop
            ? 'min-h-19 resize-y px-3 py-2.5 text-input md:text-sm'
            : 'min-h-21 resize-none p-3 text-input'
        }`}
        style={{ font: 'inherit', fontSize: desktop ? 14 : 16 }}
      />
    </div>
  )
}

export default PopupNotes
