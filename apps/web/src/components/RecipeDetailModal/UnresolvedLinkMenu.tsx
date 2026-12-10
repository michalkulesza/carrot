import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLinkedRecipeImport } from '@carrot/shared/hooks/useLinkedRecipeImport'
import type { LinkedRecipeImportResult } from '@carrot/shared/types'
import ContextMenu, { CONTEXT_MENU_TRIGGER_ATTRIBUTE } from '../ContextMenu'
import { toAnchor } from '../ContextMenu/helpers'
import type { ContextMenuAnchor, ContextMenuEntry } from '../ContextMenu/types'

const IMPORT_ICON_PATH = 'M12 4v11m-5-5 5 5 5-5M5 20h14'
const OPEN_ICON_PATH =
  'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'

interface UnresolvedLinkMenuProps {
  url: string
  parentRecipeId: string
  onOpenRecipe?: (id: string) => void
  className: string
  children: ReactNode
}

const UnresolvedLinkMenu = ({
  url,
  parentRecipeId,
  onOpenRecipe,
  className,
  children,
}: UnresolvedLinkMenuProps) => {
  const { t } = useTranslation()
  const [anchor, setAnchor] = useState<ContextMenuAnchor | null>(null)
  const [queued, setQueued] = useState(false)
  const linkedImport = useLinkedRecipeImport(parentRecipeId)
  const busy = linkedImport.isPending || queued

  const handleToggle = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const next = toAnchor(event.currentTarget.getBoundingClientRect())
      setAnchor((current) => (current ? null : next))
    },
    []
  )
  const handleClose = useCallback(() => setAnchor(null), [])

  const handleImportSuccess = useCallback(
    (result: LinkedRecipeImportResult) => {
      if (result.recipe_id) onOpenRecipe?.(result.recipe_id)
      else setQueued(true)
    },
    [onOpenRecipe]
  )

  const handleImport = useCallback(() => {
    if (busy) return
    linkedImport.mutate(url, { onSuccess: handleImportSuccess })
  }, [busy, linkedImport, url, handleImportSuccess])

  const handleOpenWebsite = useCallback(() => {
    window.open(url, '_blank', 'noopener,noreferrer')
  }, [url])

  const importLabel = t('recipes.importLinkedRecipe')
  const websiteLabel = t('recipes.openLinkedWebsite')
  const items = useMemo<ContextMenuEntry[]>(
    () => [
      {
        id: 'import',
        label: importLabel,
        iconPath: IMPORT_ICON_PATH,
        onSelect: handleImport,
      },
      {
        id: 'open-website',
        label: websiteLabel,
        iconPath: OPEN_ICON_PATH,
        onSelect: handleOpenWebsite,
      },
    ],
    [importLabel, websiteLabel, handleImport, handleOpenWebsite]
  )

  if (queued)
    return <span className={className}>{t('recipes.linkedImportQueued')}</span>

  return (
    <span className="relative inline-block">
      <button
        type="button"
        {...{ [CONTEXT_MENU_TRIGGER_ATTRIBUTE]: '' }}
        onClick={handleToggle}
        disabled={linkedImport.isPending}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        className={className}
      >
        {children}
      </button>
      {linkedImport.isError && (
        <span role="alert" className="ml-2 text-xs text-danger-ink">
          {t('recipes.linkedImportFailed')}
        </span>
      )}
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={t('recipes.linkedRecipeMenu')}
          onClose={handleClose}
        />
      )}
    </span>
  )
}

export default UnresolvedLinkMenu
