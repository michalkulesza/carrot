import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isAiConsentRequiredError } from '@carrot/shared/api/errors'
import { safeHttpUrl } from '@carrot/shared/utils/safeHttpUrl'
import { useLinkedRecipeImport } from '@carrot/shared/hooks/useLinkedRecipeImport'
import type { LinkedRecipeImportResult } from '@carrot/shared/types'
import ContextMenu from '../ContextMenu'
import type { ContextMenuEntry } from '../ContextMenu/types'
import { useMenuTrigger } from '../ContextMenu/useMenuTrigger'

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
  const { anchor, close, triggerProps } = useMenuTrigger()
  const [queued, setQueued] = useState(false)
  const linkedImport = useLinkedRecipeImport(parentRecipeId)
  const busy = linkedImport.isPending || queued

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
    const safeUrl = safeHttpUrl(url)
    if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer')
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
        {...triggerProps}
        onClick={linkedImport.isPending ? undefined : triggerProps.onClick}
        aria-disabled={linkedImport.isPending || undefined}
        className={className}
      >
        {children}
      </button>
      {linkedImport.isError && (
        <span role="alert" className="ml-2 text-xs text-danger-ink">
          {isAiConsentRequiredError(linkedImport.error)
            ? t('aiConsent.required')
            : t('recipes.linkedImportFailed')}
        </span>
      )}
      {anchor && (
        <ContextMenu
          items={items}
          anchor={anchor}
          ariaLabel={t('recipes.linkedRecipeMenu')}
          onClose={close}
        />
      )}
    </span>
  )
}

export default UnresolvedLinkMenu
