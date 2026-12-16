import { useTranslation } from 'react-i18next'
import ImportFoundChip from './ImportFoundChip'
import { PasteIcon } from './Icons'
import { parseRecipeText } from './importSources'

interface ImportTextPanelProps {
  text: string
  onTextChange: (value: string) => void
  onPasteText: () => void
}

const TITLE_PREVIEW_LENGTH = 26

const ImportTextPanel = ({
  text,
  onTextChange,
  onPasteText,
}: ImportTextPanelProps) => {
  const { t } = useTranslation()
  const parsed = parseRecipeText(text)
  const titlePreview =
    parsed.title.length > TITLE_PREVIEW_LENGTH
      ? `${parsed.title.slice(0, TITLE_PREVIEW_LENGTH)}…`
      : parsed.title

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex flex-col overflow-hidden rounded-popup border-[1.5px] transition-colors motion-reduce:transition-none focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action"
        style={{
          borderColor: text.trim()
            ? 'var(--color-success-check)'
            : 'var(--color-line)',
        }}
      >
        <div className="flex items-center gap-2 border-b border-success-tint bg-success-tint py-2.5 pl-4 pr-3">
          <span className="flex-1 text-[13px] font-bold text-success-ink">
            {t('addRecipe.pasteAnything')}
          </span>
          <button
            type="button"
            onClick={onPasteText}
            className="flex items-center gap-1.5 rounded-[9px] bg-success-check px-3 py-[7px] text-[13px] font-extrabold text-white cursor-pointer transition-[filter] motion-reduce:transition-none hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-success-check"
          >
            <PasteIcon />
            {t('addRecipe.paste')}
          </button>
        </div>
        <textarea
          id="recipe-text"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder={t('addRecipe.pasteTextPlaceholder')}
          aria-label={t('addRecipe.methodText')}
          data-refocus=""
          className="h-[260px] w-full resize-none bg-surface-raised p-4 text-base leading-[1.55] text-ink outline-none placeholder:text-ink-placeholder sm:h-[220px]"
        />
        <div className="flex items-center border-t border-control px-4 py-2">
          <span className="flex-1 text-[13px] font-semibold text-ink-tertiary">
            {!parsed.chars
              ? ''
              : parsed.ingredients && parsed.steps
                ? t('addRecipe.hintReady')
                : t('addRecipe.hintMissing')}
          </span>
          <span className="text-xs font-semibold text-ink-placeholder">
            {parsed.chars
              ? t('addRecipe.charCount', { count: parsed.chars })
              : ''}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <ImportFoundChip
          found={!!parsed.title}
          label={t('addRecipe.foundTitle', { title: titlePreview })}
          missingLabel={t('addRecipe.noTitleYet')}
        />
        <ImportFoundChip
          found={parsed.ingredients > 0}
          label={t('addRecipe.foundIngredients', {
            count: parsed.ingredients,
          })}
          missingLabel={t('addRecipe.noIngredientsYet')}
        />
        <ImportFoundChip
          found={parsed.steps > 0}
          label={t('addRecipe.foundSteps', { count: parsed.steps })}
          missingLabel={t('addRecipe.noStepsYet')}
        />
      </div>
    </div>
  )
}

export default ImportTextPanel
