import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEventHandler,
  type ReactNode,
} from 'react'
import { AnimatePresence } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'
import type { RecipeOut, SaveComponent } from '@carrot/shared/types'
import { hasIngredientConversions } from '@carrot/shared/utils/unitConversions'
import { isAllergenUnchecked } from '@carrot/shared/utils/allergenKeys'
import { normalizeAllergenKey } from '../../pages/SettingsPage/helpers'
import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'
import NewTabNotice from '../NewTabNotice'
import { getRecipeAllergens, scrollBehavior } from './helpers'
import RecipeHeading from './RecipeHeading'
import PopupNotes from './PopupNotes'
import PopupSourceNotes from './PopupSourceNotes'
import {
  ChevronDownIcon,
  CloseIcon,
  ListIcon,
  PlayIcon,
  StarIcon,
} from './PopupIcons'
import RecipeActionRow from './RecipeActionRow'
import RecipeIngredientsCard from './RecipeIngredientsCard'
import RecipeIngredientsSheet from './RecipeIngredientsSheet'
import RecipeRailBar from './RecipeRailBar'
import RecipeSpecSheet from './RecipeSpecSheet'
import RecipeStepList from './RecipeStepList'
import AllergenStatusNotice from './AllergenStatusNotice'
import ShareRecipeDialog from './ShareRecipeDialog'
import type { IngredientAddStatuses } from './ingredientAddStatus'
import { useIsDesktop } from './useIsDesktop'
import { useRailPhotoHidden } from './useRailPhotoHidden'
import { useUnifiedIngredients } from './useUnifiedIngredients'

interface RecipeViewLayoutProps {
  recipe: RecipeOut
  components: SaveComponent[]
  unitSystem: string
  showOriginal: boolean
  onToggleShowOriginal: () => void
  servingScale: number
  selectedServings: number | null
  onDecreaseServings: () => void
  onIncreaseServings: () => void
  wakeLockActive: boolean
  onToggleWakeLock: () => void
  activeAllergens: string[]
  addStatuses: IngredientAddStatuses
  checkedIngredients: Set<string>
  onToggleIngredient: (key: string) => void
  onReplaceIngredient: (
    componentIndex: number,
    ingredientIndex: number,
    substitute: string
  ) => void
  onRestoreIngredient: (componentIndex: number, ingredientIndex: number) => void
  onAddIngredient: (componentIndex: number, ingredientIndex: number) => void
  onAddAllIngredients: () => void
  onToggleFavourite: () => void
  onEdit: () => void
  editPending: boolean
  onOpenMealPlan: () => void
  onOpenCookMode: () => void
  onClose: () => void
  notes: string
  onNotesChange: (value: string) => void
  onNotesBlur: FocusEventHandler<HTMLTextAreaElement>
  banners: ReactNode
  renderRelated: (desktop: boolean) => ReactNode
  onOpenRecipe?: (id: string) => void
}

const Chip = ({
  tone,
  children,
}: {
  tone: 'tag' | 'allergen'
  children: ReactNode
}) => (
  <span
    className={`rounded-full px-2.25 py-0.75 text-xs font-bold ${
      tone === 'tag'
        ? 'bg-action-tint text-action-tint-ink'
        : 'bg-note text-allergen-ink'
    }`}
  >
    {children}
  </span>
)

const RecipeViewLayout = ({
  recipe,
  components,
  unitSystem,
  showOriginal,
  onToggleShowOriginal,
  servingScale,
  selectedServings,
  onDecreaseServings,
  onIncreaseServings,
  wakeLockActive,
  onToggleWakeLock,
  activeAllergens,
  addStatuses,
  checkedIngredients,
  onToggleIngredient,
  onReplaceIngredient,
  onRestoreIngredient,
  onAddIngredient,
  onAddAllIngredients,
  onToggleFavourite,
  onEdit,
  editPending,
  onOpenMealPlan,
  onOpenCookMode,
  onClose,
  notes,
  onNotesChange,
  onNotesBlur,
  banners,
  renderRelated,
  onOpenRecipe,
}: RecipeViewLayoutProps) => {
  const { t } = useTranslation()
  const newTabNoticeId = useId()
  const desktop = useIsDesktop()
  const railRef = useRef<HTMLElement>(null)
  const photoRef = useRef<HTMLDivElement>(null)
  const photoHidden = useRailPhotoHidden(desktop, railRef, photoRef)
  const [shareOpen, setShareOpen] = useState(false)
  const [shoppingMode, setShoppingMode] = useState(false)
  const [ingredientsOpen, setIngredientsOpen] = useState(false)
  const [doneSteps, setDoneSteps] = useState<Set<string>>(new Set())
  const { items, formatParts } = useUnifiedIngredients(
    components,
    unitSystem,
    showOriginal,
    servingScale
  )
  const thumbnail = proxyUrl(recipe.thumbnail_url)
  const sourceHref = safeHttpUrl(recipe.source_url)
  const hasSteps = components.some((component) => component.steps.length > 0)
  const allClaimed =
    items.length > 0 && items.every(({ key }) => addStatuses.has(key))
  const allergens = getRecipeAllergens(recipe)
  const hasConversions = hasIngredientConversions(components, unitSystem)
  const conversionLegend = hasConversions && !showOriginal

  const handleToggleStep = (key: string) =>
    setDoneSteps((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)

      return next
    })

  const allergenUncertain = recipe.allergen_status === 'uncertain'
  const allergenChecking = recipe.allergen_status === 'checking'
  const hasCheckingLine =
    allergenChecking &&
    items.some(({ component, ingredientIndex }) =>
      isAllergenUnchecked(component.ingredient_flags?.[ingredientIndex])
    )

  useEffect(() => {
    if (hasCheckingLine) trackAllergenCheckingSeen(recipe.id, 'line')
  }, [hasCheckingLine, recipe.id])

  const allergenNotice =
    allergenUncertain || allergenChecking ? (
      <AllergenStatusNotice recipeId={recipe.id} checking={allergenChecking} />
    ) : null
  const checklist = {
    items,
    formatParts,
    checkedIngredients,
    onToggleIngredient,
    onReplaceIngredient,
    onRestoreIngredient,
    activeAllergens,
    unitSystem,
    showOriginal,
    conversionLegend,
    servingScale,
    shoppingMode,
    addStatuses,
    onAddIngredient,
    allergenUncertain,
    allergenChecking,
    onOpenRecipe,
    recipeId: recipe.id,
  }
  const toggleShoppingMode = () => setShoppingMode((current) => !current)

  const stepList = (
    <RecipeStepList
      components={components}
      unitSystem={unitSystem}
      showOriginal={showOriginal}
      recipeId={recipe.id}
      recipeTitle={recipe.title}
      doneSteps={doneSteps}
      onToggleStep={handleToggleStep}
      desktop={desktop}
    />
  )
  const titleClass = desktop
    ? 'text-title font-extrabold leading-[1.2]'
    : 'text-display font-extrabold leading-[1.2] tracking-snug [text-wrap:balance]'
  const infoPanel = (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          {taxonomyEntries(recipe.taxonomy).map(({ group, slug }) => (
            <Chip key={`${group}:${slug}`} tone="tag">
              {taxonomyLabel(t, group, slug)}
            </Chip>
          ))}
          {allergens.map((allergen) => (
            <Chip key={allergen} tone="allergen">
              <span aria-hidden="true">⚠</span>{' '}
              {t(`allergens.${normalizeAllergenKey(allergen)}`, {
                defaultValue: allergen,
              })}
            </Chip>
          ))}
        </div>
        <div className={titleClass}>
          <RecipeHeading>
            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby={newTabNoticeId}
                className="hover:text-action-ink"
              >
                {recipe.title}
              </a>
            ) : (
              recipe.title
            )}
          </RecipeHeading>
          {sourceHref && <NewTabNotice id={newTabNoticeId} />}
        </div>
        {(recipe.creator_handle || recipe.added_by) && (
          <p className="text-meta font-semibold text-ink-tertiary">
            {[
              recipe.creator_handle
                ? t('recipes.byCreator', { handle: recipe.creator_handle })
                : '',
              recipe.added_by
                ? t('recipes.addedByName', { name: recipe.added_by })
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
      <RecipeActionRow
        isFavourite={recipe.is_favourite}
        onToggleFavourite={onToggleFavourite}
        onShare={() => setShareOpen(true)}
        onOpenMealPlan={onOpenMealPlan}
        onEdit={onEdit}
        editPending={editPending}
        showOriginalToggle={unitSystem !== 'original'}
        showOriginal={showOriginal}
        onToggleShowOriginal={onToggleShowOriginal}
        desktop={desktop}
      />
      <RecipeSpecSheet
        recipe={recipe}
        selectedServings={selectedServings}
        onDecreaseServings={onDecreaseServings}
        onIncreaseServings={onIncreaseServings}
        wakeLockActive={wakeLockActive}
        onToggleWakeLock={onToggleWakeLock}
        desktop={desktop}
      />
    </>
  )
  const sourceNotes = recipe.source_notes?.trim()
  const sourceNotesSection = sourceNotes ? (
    <PopupSourceNotes notes={sourceNotes} desktop={desktop} />
  ) : null
  const notes_ = (
    <PopupNotes
      value={notes}
      onChange={onNotesChange}
      onBlur={onNotesBlur}
      desktop={desktop}
    />
  )
  const share = (
    <ShareRecipeDialog
      recipe={recipe}
      open={shareOpen}
      onClose={() => setShareOpen(false)}
    />
  )

  if (desktop) {
    return (
      <div className="grid h-full min-h-0 grid-cols-[var(--container-narrow)_minmax(0,1fr)] bg-surface-raised text-ink">
        <aside
          ref={railRef}
          className="flex min-h-0 flex-col overflow-auto overscroll-contain border-r border-line bg-surface-raised"
        >
          <RecipeRailBar
            title={recipe.title}
            thumbnailUrl={recipe.thumbnail_url}
            visible={photoHidden}
            onBackToTop={() =>
              railRef.current?.scrollTo({ top: 0, behavior: scrollBehavior() })
            }
          />
          <div
            ref={photoRef}
            className="mx-3 mt-3 h-50 shrink-0 overflow-hidden rounded-control bg-control"
          >
            {thumbnail && (
              <NetworkImage
                src={thumbnail}
                size="hero"
                sizes="480px"
                alt=""
                className="h-full w-full object-cover"
              />
            )}
          </div>
          <div className="flex flex-col gap-4.5 px-5.5 pb-6 pt-4.5">
            {infoPanel}
            {sourceNotesSection}
            {notes_}
            {renderRelated(true)}
          </div>
        </aside>
        <div className="flex min-h-0 flex-col">
          <header className="flex items-center gap-4 border-b border-line px-7 py-5">
            <h2 className="flex-1 text-subtitle font-extrabold">
              {t('recipes.recipeHeading')}
            </h2>
            <button
              type="button"
              onClick={onOpenCookMode}
              disabled={!hasSteps}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-action px-5 py-2.75 text-body font-extrabold text-action-foreground hover:bg-action-hover disabled:opacity-50"
            >
              <PlayIcon size={15} />
              {t('cookMode.start')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="flex h-10 w-10 items-center justify-center rounded-field text-ink-secondary hover:bg-control"
            >
              <CloseIcon size={18} />
            </button>
          </header>
          <div className="flex flex-1 flex-col gap-3 overflow-auto overscroll-contain px-7 py-5">
            {banners}
            {items.length > 0 && (
              <RecipeIngredientsCard
                {...checklist}
                servings={selectedServings}
                allClaimed={allClaimed}
                onAddAll={onAddAllIngredients}
                onToggleShoppingMode={toggleShoppingMode}
              />
            )}
            {allergenNotice}
            {stepList}
          </div>
        </div>
        {share}
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-surface-raised text-ink">
      <div className="flex-1 overflow-auto overscroll-contain pb-30 [scrollbar-width:none]">
        <div className="relative h-85 bg-control">
          {thumbnail && (
            <NetworkImage
              src={thumbnail}
              size="hero"
              sizes="100vw"
              alt=""
              className="h-full w-full object-cover"
              eager
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-30 bg-gradient-to-b from-[rgba(20,16,24,0.45)] to-[rgba(20,16,24,0)]" />
          <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-raised/[0.94]"
            >
              <ChevronDownIcon size={20} />
            </button>
            <button
              type="button"
              onClick={onToggleFavourite}
              aria-label={
                recipe.is_favourite
                  ? t('recipes.removeFromFavourites')
                  : t('recipes.addToFavourites')
              }
              className={`flex h-11 w-11 items-center justify-center rounded-full bg-surface-raised/[0.94] ${
                recipe.is_favourite ? 'text-action' : 'text-ink-body'
              }`}
            >
              <StarIcon
                fill={recipe.is_favourite ? 'var(--color-action)' : 'none'}
              />
            </button>
          </div>
        </div>
        <div className="relative -mt-6 flex flex-col gap-4.5 rounded-t-3xl bg-surface-raised px-5 pt-5.5">
          {infoPanel}
          {banners}
          {stepList}
          {sourceNotesSection}
          {notes_}
          {renderRelated(false)}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex gap-2.5 bg-gradient-to-b from-surface-raised/0 to-surface-raised to-[22%] px-4 pb-7.5 pt-3">
        <button
          type="button"
          onClick={() => setIngredientsOpen(true)}
          className="flex h-(--size-control) flex-1 items-center justify-center gap-2 cursor-pointer rounded-control border border-line bg-surface-raised text-body font-extrabold shadow-button transition-colors hover:bg-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none"
        >
          <ListIcon size={17} />
          {t('recipes.sectionIngredients')}
          <span className="font-bold text-ink-tertiary">{items.length}</span>
        </button>
        <button
          type="button"
          onClick={onOpenCookMode}
          disabled={!hasSteps}
          className="flex h-(--size-control) flex-1 items-center justify-center gap-2 rounded-control cursor-pointer bg-action text-body font-extrabold text-action-foreground shadow-button transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:transition-none disabled:cursor-default disabled:opacity-50"
        >
          <PlayIcon size={15} />
          {t('cookMode.start')}
        </button>
      </div>
      <AnimatePresence>
        {ingredientsOpen && (
          <RecipeIngredientsSheet
            notice={allergenNotice}
            key="ingredients-sheet"
            {...checklist}
            servings={selectedServings}
            onDecreaseServings={onDecreaseServings}
            onIncreaseServings={onIncreaseServings}
            allClaimed={allClaimed}
            onAddAll={onAddAllIngredients}
            onToggleShoppingMode={toggleShoppingMode}
            onClose={() => setIngredientsOpen(false)}
          />
        )}
      </AnimatePresence>
      {share}
    </div>
  )
}

export default RecipeViewLayout
