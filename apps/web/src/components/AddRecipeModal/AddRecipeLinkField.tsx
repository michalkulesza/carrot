import { toast } from '@heroui/react'
import { useId, useRef, type ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { readClipboard } from './helpers'
import { LinkIcon, PasteIcon } from './Icons'
import { PLATFORM_COLORS, detectPlatform } from './importSources'

interface AddRecipeLinkFieldProps {
  url: string
  onUrlChange: (value: string) => void
  onLinkPasted: (value: string) => void
  disabled?: boolean
}

const AddRecipeLinkField = ({
  url,
  onUrlChange,
  onLinkPasted,
  disabled = false,
}: AddRecipeLinkFieldProps) => {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const readingRef = useRef(false)
  const canHover = window.matchMedia(
    '(hover: hover) and (pointer: fine)'
  ).matches
  const platform = detectPlatform(url)
  const platformColors = platform ? PLATFORM_COLORS[platform] : null
  const platformLabel =
    platform === 'Website' ? t('addRecipe.platformWebsite') : platform

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text').trim()
    if (detectPlatform(text) === null) return

    event.preventDefault()
    onLinkPasted(text)
  }

  const handlePasteClick = async () => {
    if (readingRef.current || disabled) return
    readingRef.current = true
    try {
      const text = await readClipboard()
      if (!text) {
        inputRef.current?.focus()
        toast.danger(t('addRecipe.clipboardUnavailable'), { timeout: 4000 })

        return
      }
      if (detectPlatform(text) === null) onUrlChange(text)
      else onLinkPasted(text)
    } finally {
      readingRef.current = false
    }
  }

  return (
    <div className="flex h-(--size-control) items-center gap-2.5 rounded-panel bg-surface-raised px-3.5 shadow-[inset_0_0_0_1px_var(--color-input-border)] transition-shadow focus-within:shadow-[inset_0_0_0_1.5px_var(--color-fill-strong),0_0_0_3px_color-mix(in_srgb,var(--color-fill-strong)_10%,transparent)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action">
      <span className="shrink-0 text-ink-body">
        <LinkIcon />
      </span>
      <input
        ref={inputRef}
        id="recipe-url"
        autoFocus={canHover}
        type="text"
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={url}
        onChange={(event) => onUrlChange(event.target.value)}
        onPaste={handlePaste}
        placeholder={t('addRecipe.pasteLinkPlaceholder')}
        aria-label={t('addRecipe.recipeUrl')}
        aria-describedby={hintId}
        data-refocus=""
        className="min-w-0 flex-1 bg-transparent text-input md:text-body text-ink outline-none placeholder:text-ink-tertiary"
      />
      <span id={hintId} className="sr-only">
        {t('a11y.library.pasteImportHint')}
      </span>
      {platformColors && (
        <span
          className="shrink-0 rounded-full px-2.25 py-0.75 text-xs font-extrabold"
          style={{ background: platformColors.bg, color: platformColors.fg }}
        >
          {platformLabel}
        </span>
      )}
      <button
        type="button"
        onClick={() => void handlePasteClick()}
        disabled={disabled}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-badge bg-line px-2.5 py-1.75 text-meta font-extrabold text-ink-body transition-colors motion-reduce:transition-none hover:bg-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong disabled:cursor-default disabled:opacity-50 disabled:hover:bg-line min-h-6 disabled:hover:text-ink-body"
      >
        <PasteIcon />
        {t('addRecipe.paste')}
      </button>
    </div>
  )
}

export default AddRecipeLinkField
