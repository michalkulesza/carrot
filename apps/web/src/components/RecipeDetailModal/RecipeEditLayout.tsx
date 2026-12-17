import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEventHandler,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import SegmentedControl from '../SegmentedControl'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import { isAllergenUnchecked } from '@carrot/shared/utils/allergenKeys'
import type { RecipeTaxonomy } from '@carrot/shared/taxonomy'
import type { RecipeOut } from '@carrot/shared/types'
import { scrollBehavior, type EditState } from './helpers'
import type { useRecipeDraft } from './useRecipeDraft'
import AllergenStatusNotice from './AllergenStatusNotice'
import EditDeleteZone from './EditDeleteZone'
import { SectionHeading } from './EditControls'
import RecipeHeading from './RecipeHeading'
import RecipeRailBar from './RecipeRailBar'
import EditIdentity from './EditIdentity'
import EditIngredients from './EditIngredients'
import EditSpecSheet from './EditSpecSheet'
import EditSteps from './EditSteps'
import PopupNotes from './PopupNotes'
import { useIsDesktop } from './useIsDesktop'
import { useRailPhotoHidden } from './useRailPhotoHidden'

type Draft = ReturnType<typeof useRecipeDraft>

interface RecipeEditLayoutProps {
  recipe: RecipeOut
  draft: EditState
  draftActions: Omit<Draft, 'draft' | 'setDraft'>
  dirty: boolean
  busy: boolean
  error: string | null
  confirmingDelete: boolean
  canDelete: boolean
  householdName: string | null
  isAuthor: boolean
  taxonomy: RecipeTaxonomy
  onTaxonomyChange: (taxonomy: RecipeTaxonomy) => void
  fileInputRef: RefObject<HTMLInputElement | null>
  imgUploading: boolean
  notes: string
  onNotesChange: (value: string) => void
  onNotesBlur: FocusEventHandler<HTMLTextAreaElement>
  onSave: () => void
  onCancel: () => void
  onRequestDelete: () => void
  onCancelDelete: () => void
  onRemoveFromHousehold: () => void
  onDeleteEverywhere: () => void
  renderRelated: (desktop: boolean) => ReactNode
}

type IngredientsMode = 'rows' | 'text'

const ModeToggle = ({
  textMode,
  onChange,
}: {
  textMode: boolean
  onChange: (textMode: boolean) => void
}) => {
  const { t } = useTranslation()

  const options = useMemo(
    () => [
      { value: 'rows' as const, label: t('recipes.rowsView') },
      { value: 'text' as const, label: t('recipes.pasteText') },
    ],
    [t]
  )

  const handleChange = useCallback(
    (mode: IngredientsMode) => onChange(mode === 'text'),
    [onChange]
  )

  const mode: IngredientsMode = textMode ? 'text' : 'rows'

  return (
    <SegmentedControl
      options={options}
      value={mode}
      onChange={handleChange}
      ariaLabel={t('recipes.sectionIngredients')}
    />
  )
}

const RecipeEditLayout = ({
  recipe,
  draft,
  draftActions,
  dirty,
  busy,
  error,
  confirmingDelete,
  canDelete,
  householdName,
  isAuthor,
  taxonomy,
  onTaxonomyChange,
  fileInputRef,
  imgUploading,
  notes,
  onNotesChange,
  onNotesBlur,
  onSave,
  onCancel,
  onRequestDelete,
  onCancelDelete,
  onRemoveFromHousehold,
  onDeleteEverywhere,
  renderRelated,
}: RecipeEditLayoutProps) => {
  const { t } = useTranslation()
  const desktop = useIsDesktop()
  const [textMode, setTextMode] = useState(false)
  const railRef = useRef<HTMLElement>(null)
  const photoRef = useRef<HTMLDivElement>(null)
  const photoHidden = useRailPhotoHidden(desktop, railRef, photoRef)
  const showComponentNames = draft.components.length > 1
  const ingredientCount = draft.components.reduce(
    (sum, component) => sum + component.ingredients.length,
    0
  )
  const stepCount = draft.components.reduce(
    (sum, component) => sum + component.steps.length,
    0
  )
  const canSave = dirty && !busy

  const identity = (
    <EditIdentity
      recipe={recipe}
      draft={draft}
      onTitleChange={(value) => draftActions.setField('title', value)}
      taxonomy={taxonomy}
      onTaxonomyChange={onTaxonomyChange}
      fileInputRef={fileInputRef}
      photoRef={photoRef}
      imgUploading={imgUploading}
      onRemovePhoto={() => draftActions.setThumbnailUrl(null)}
    />
  )
  const spec = <EditSpecSheet draft={draft} onField={draftActions.setField} />
  const allergenChecking = recipe.allergen_status === 'checking'
  const hasCheckingLine =
    allergenChecking &&
    draft.components.some((component) =>
      component.ingredients.some((_, index) =>
        isAllergenUnchecked(component.ingredient_flags?.[index])
      )
    )

  useEffect(() => {
    if (hasCheckingLine) trackAllergenCheckingSeen(recipe.id, 'line')
  }, [hasCheckingLine, recipe.id])

  const allergenNotice =
    allergenChecking || recipe.allergen_status === 'uncertain' ? (
      <AllergenStatusNotice recipeId={recipe.id} checking={allergenChecking} />
    ) : null
  const notesField = (
    <PopupNotes
      value={notes}
      onChange={onNotesChange}
      onBlur={onNotesBlur}
      desktop={desktop}
    />
  )
  const deleteZone = (
    <EditDeleteZone
      confirming={confirmingDelete}
      busy={busy}
      canDelete={canDelete}
      householdName={householdName}
      isAuthor={isAuthor}
      onRequestDelete={onRequestDelete}
      onCancelDelete={onCancelDelete}
      onRemoveFromHousehold={onRemoveFromHousehold}
      onDeleteEverywhere={onDeleteEverywhere}
    />
  )

  const componentName = (name: string) =>
    showComponentNames ? (
      <h3 className="text-sm font-bold text-ink-secondary">{name}</h3>
    ) : null

  const ingredients = (
    <section className="flex flex-col gap-2.5">
      <SectionHeading
        title={t('recipes.sectionIngredients')}
        count={t('recipes.ingredientsCount', { count: ingredientCount })}
      >
        <ModeToggle textMode={textMode} onChange={setTextMode} />
      </SectionHeading>
      {draft.components.map((component, ci) => (
        <div key={ci} className="flex flex-col gap-2">
          {componentName(component.name)}
          <EditIngredients
            component={component}
            componentIndex={ci}
            textMode={textMode}
            allergenChecking={allergenChecking}
            onChange={draftActions.setIngredient}
            onAdd={draftActions.addIngredient}
            onRemove={draftActions.removeIngredient}
            onReplaceAll={draftActions.replaceIngredients}
          />
        </div>
      ))}
    </section>
  )
  const steps = (
    <section className="flex flex-col gap-2.5">
      <SectionHeading
        title={t('recipes.method')}
        count={t('recipes.stepsCount', { count: stepCount })}
      />
      {draft.components.map((component, ci) => (
        <div key={ci} className="flex flex-col gap-2">
          {componentName(component.name)}
          <EditSteps
            component={component}
            componentIndex={ci}
            onChange={draftActions.setStep}
            onAdd={draftActions.addStep}
            onRemove={draftActions.removeStep}
          />
        </div>
      ))}
    </section>
  )

  const status = dirty
    ? `● ${t('recipes.unsavedChanges')}`
    : t('recipes.noChangesYet')
  const statusColor = dirty ? 'text-action-ink' : 'text-ink-tertiary'
  const errorBanner = error && (
    <p
      role="alert"
      className="rounded-xl bg-danger-tint px-3.5 py-2.5 text-sm font-bold text-danger-ink"
    >
      {error}
    </p>
  )

  if (desktop) {
    return (
      <div className="grid h-full min-h-0 grid-cols-[var(--container-narrow)_minmax(0,1fr)] bg-surface-raised text-ink">
        <aside
          ref={railRef}
          className="flex min-h-0 flex-col gap-4.5 overflow-auto overscroll-contain border-r border-line bg-surface-raised px-5.5 pb-6 pt-3 [scrollbar-width:thin]"
        >
          <RecipeRailBar
            title={draft.title}
            thumbnailUrl={draft.thumbnail_url}
            className="-mx-5.5 -mb-4.5"
            visible={photoHidden}
            onBackToTop={() =>
              railRef.current?.scrollTo({ top: 0, behavior: scrollBehavior() })
            }
          />
          {identity}
          {spec}
          {allergenNotice}
          {notesField}
          {renderRelated(true)}
          {deleteZone}
        </aside>
        <div className="flex min-h-0 flex-col">
          <header className="flex shrink-0 items-center gap-3 border-b border-line py-4 pl-7 pr-6">
            <RecipeHeading className="sr-only">
              {t('recipes.editRecipe')}
            </RecipeHeading>
            <span className="flex items-center gap-1.5 rounded-full bg-action-tint px-3 py-1.5 text-meta font-extrabold text-action-ink">
              {t('recipes.editingBadge')}
            </span>
            <span role="status" className={`text-sm font-bold ${statusColor}`}>
              {status}
            </span>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => !busy && onCancel()}
              aria-disabled={busy || undefined}
              className="rounded-xl bg-control px-4.5 py-2.5 text-body font-extrabold hover:bg-line aria-disabled:opacity-60"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => canSave && onSave()}
              aria-disabled={!canSave || undefined}
              className="rounded-xl bg-action px-5.5 py-2.5 text-body font-extrabold text-action-foreground transition-colors aria-disabled:cursor-default aria-disabled:bg-action/40"
            >
              {busy ? t('common.saving') : t('common.save')}
            </button>
          </header>
          <div className="flex flex-1 flex-col gap-6 overflow-auto overscroll-contain px-7 pb-8 pt-5">
            {errorBanner}
            {ingredients}
            {steps}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface-raised text-ink">
      <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-line px-2 pb-2.5 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={() => !busy && onCancel()}
          aria-disabled={busy || undefined}
          className="justify-self-start px-3 py-2.5 text-body font-bold text-ink-body aria-disabled:opacity-60"
        >
          {t('common.cancel')}
        </button>
        <div className="flex flex-col items-center">
          <div className="text-body font-extrabold">
            <RecipeHeading>{t('recipes.editRecipe')}</RecipeHeading>
          </div>
          <span role="status" className={`text-xs font-bold ${statusColor}`}>
            {status}
          </span>
        </div>
        <button
          type="button"
          onClick={() => canSave && onSave()}
          aria-disabled={!canSave || undefined}
          className="justify-self-end px-3 py-2.5 text-body font-extrabold text-action-ink aria-disabled:text-ink-tertiary"
        >
          {busy ? t('common.saving') : t('common.save')}
        </button>
      </header>
      <div className="flex flex-1 flex-col gap-5 overflow-auto overscroll-contain px-4.5 pb-10 pt-3.5 [scrollbar-width:none]">
        {errorBanner}
        {identity}
        {spec}
        {allergenNotice}
        {ingredients}
        {steps}
        {notesField}
        {renderRelated(false)}
        {deleteZone}
      </div>
    </div>
  )
}

export default RecipeEditLayout
