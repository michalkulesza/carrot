import type { ClipboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LinkIcon } from './ImportIcons'
import { PLATFORM_COLORS, detectPlatform } from './importSources'

interface AddRecipeLinkFieldProps {
  url: string
  onUrlChange: (value: string) => void
  onLinkPasted: (value: string) => void
}

const AddRecipeLinkField = ({
  url,
  onUrlChange,
  onLinkPasted,
}: AddRecipeLinkFieldProps) => {
  const { t } = useTranslation()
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

  return (
    <div className="flex h-[52px] items-center gap-2.5 rounded-[15px] bg-surface-raised px-3.5 shadow-[inset_0_0_0_1px_var(--color-line)] transition-shadow focus-within:shadow-[inset_0_0_0_1.5px_var(--color-fill-strong),0_0_0_3px_color-mix(in_srgb,var(--color-fill-strong)_10%,transparent)]">
      <span className="shrink-0 text-ink-body">
        <LinkIcon />
      </span>
      <input
        id="recipe-url"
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
        className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-placeholder"
      />
      {platformColors && (
        <span
          className="shrink-0 rounded-full px-[9px] py-[3px] text-xs font-extrabold"
          style={{ background: platformColors.bg, color: platformColors.fg }}
        >
          {platformLabel}
        </span>
      )}
    </div>
  )
}

export default AddRecipeLinkField
