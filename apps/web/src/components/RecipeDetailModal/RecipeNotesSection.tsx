import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FocusEventHandler,
} from 'react'
import { useTranslation } from 'react-i18next'

interface RecipeNotesSectionProps {
  value: string
  onChange: (v: string) => void
  onBlur: FocusEventHandler<HTMLTextAreaElement>
  saving: boolean
  fontSizeIndex: number
}

const TEXT_SIZE_CLASSES = [
  'text-sm',
  'text-base',
  'text-[17px]',
  'text-xl',
  'text-2xl',
] as const

const textareaStyle: CSSProperties = {
  minHeight: '4rem',
  fieldSizing: 'content',
} as CSSProperties

const RecipeNotesSection = ({
  value,
  onChange,
  onBlur,
  saving,
  fontSizeIndex,
}: RecipeNotesSectionProps) => {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) =>
    onChange(e.target.value)
  const handleBlur: FocusEventHandler<HTMLTextAreaElement> = (e) => {
    setEditing(false)
    onBlur(e)
  }

  return (
    <div className="pt-2 pb-4 border-b border-divider">
      <p className="text-xs font-semibold uppercase text-ink-tertiary mb-1.5">
        {t('recipes.notes')}
        {saving && (
          <span className="ml-2 font-normal normal-case text-ink-tertiary">
            {t('common.saving')}
          </span>
        )}
      </p>
      {editing ? (
        <textarea
          ref={inputRef}
          value={value}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={t('common.tapToAddNotes')}
          rows={3}
          className={`w-full ${TEXT_SIZE_CLASSES[fontSizeIndex]} bg-surface-card border border-input-border rounded-lg px-3 py-2 focus:outline-none focus:border-action resize-none leading-relaxed placeholder:text-ink-tertiary`}
          style={textareaStyle}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={`w-full min-h-16 text-left ${TEXT_SIZE_CLASSES[fontSizeIndex]} rounded-lg border border-line bg-surface-card px-3 py-2 leading-relaxed text-ink-body transition-colors hover:bg-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/30`}
        >
          {value || (
            <span className="text-ink-tertiary">
              {t('common.tapToAddNotes')}
            </span>
          )}
        </button>
      )}
    </div>
  )
}

export default RecipeNotesSection
