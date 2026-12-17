import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteNavigation } from '../../routing/useRouteNavigation'
import {
  CameraIcon,
  LinkIcon,
  ListIcon,
  PasteIcon,
} from '../../components/AddRecipeModal/Icons'
import {
  PLATFORM_COLORS,
  SOURCE_STYLES,
  type LinkPlatform,
} from '../../components/AddRecipeModal/importSources'

interface NoRecipesEmptyStateProps {
  /** Opens the Add recipe modal on the link tab. Defaults to openAddRecipe('url'). */
  onAddRecipe?: () => void
  /** Starts a blank recipe. The blank-recipe flow lives inside AddRecipeModal, so the default opens the modal. */
  onWriteRecipe?: () => void
}

interface SourceChip {
  key: string
  /** Brand names are shown as-is; generic sources carry a translation key instead. */
  label?: string
  labelKey?: string
  background: string
  color: string
  icon: ReactNode
}

const platformChip = (
  platform: LinkPlatform,
  initials: string
): SourceChip => ({
  key: platform,
  label: platform,
  background: PLATFORM_COLORS[platform].bg,
  color: PLATFORM_COLORS[platform].fg,
  icon: <span className="text-label font-extrabold">{initials}</span>,
})

const SOURCE_CHIPS: SourceChip[] = [
  platformChip('Instagram', 'IG'),
  platformChip('TikTok', 'TT'),
  platformChip('YouTube', 'YT'),
  {
    key: 'web',
    labelKey: 'recipes.empty.sourceWeb',
    background: SOURCE_STYLES.url.tile,
    color: SOURCE_STYLES.url.title,
    icon: <LinkIcon />,
  },
  {
    key: 'photo',
    labelKey: 'recipes.empty.sourcePhoto',
    background: SOURCE_STYLES.image.tile,
    color: SOURCE_STYLES.image.title,
    icon: <CameraIcon />,
  },
  {
    key: 'text',
    labelKey: 'recipes.empty.sourceText',
    background: SOURCE_STYLES.text.tile,
    color: SOURCE_STYLES.text.title,
    icon: <ListIcon />,
  },
]

const PRIMARY_BUTTON_CLASS =
  'flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-thumb bg-fill-strong px-4.5 text-body font-semibold text-fill-strong-ink shadow-fill-strong cursor-pointer transition-opacity motion-reduce:transition-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong'
const SECONDARY_BUTTON_CLASS =
  'flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-thumb bg-control px-4.5 text-body font-semibold text-ink cursor-pointer transition-colors motion-reduce:transition-none hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong'

const NoRecipesEmptyState = ({
  onAddRecipe,
  onWriteRecipe,
}: NoRecipesEmptyStateProps) => {
  const { t } = useTranslation()
  const { openAddRecipe } = useRouteNavigation()

  const handlePasteLink = () => {
    if (onAddRecipe) onAddRecipe()
    else openAddRecipe('url')
  }
  const handleAddFromLibrary = () => openAddRecipe('url', { focus: 'library' })
  const handleWriteRecipe = () => {
    if (onWriteRecipe) onWriteRecipe()
    else openAddRecipe('url')
  }

  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 text-center gap-6">
      <div className="flex items-center gap-2" aria-hidden="true">
        {SOURCE_CHIPS.map((chip) => (
          <span
            key={chip.key}
            title={chip.labelKey ? t(chip.labelKey) : chip.label}
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ background: chip.background, color: chip.color }}
          >
            {chip.icon}
          </span>
        ))}
      </div>
      <h2 className="text-title font-bold text-ink">
        {t('recipes.empty.title')}
      </h2>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handlePasteLink}
          className={PRIMARY_BUTTON_CLASS}
        >
          <PasteIcon />
          {t('recipes.empty.pasteLink')}
        </button>
        <button
          type="button"
          onClick={handleWriteRecipe}
          className={SECONDARY_BUTTON_CLASS}
        >
          {t('recipes.empty.writeRecipe')}
        </button>
        <button
          type="button"
          onClick={handleAddFromLibrary}
          className={SECONDARY_BUTTON_CLASS}
        >
          {t('addRecipe.fromMyRecipes')}
        </button>
      </div>
    </div>
  )
}

export default NoRecipesEmptyState
