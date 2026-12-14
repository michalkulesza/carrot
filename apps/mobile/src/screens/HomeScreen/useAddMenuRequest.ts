import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AddRecipeSheet } from '../../components/AddRecipeDrawer'
import { menuIcons, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { lightHaptic } from '../../components/ui/haptics'
import { useAddMenu } from './useAddMenu'

export const useAddMenuRequest = (onOpenSheet: (sheet: AddRecipeSheet) => void) => {
  const { t } = useTranslation()
  const { openMenu } = useContextMenu()
  const [open, setOpen] = useState(false)
  const {
    hasUrl,
    hasPersonalRecipes,
    importClipboardLink,
    openLinkSheet,
    openTextSheet,
    openPersonalLibrary,
    writeFromScratch,
    takePhoto,
    pickFromLibrary,
  } = useAddMenu(open, onOpenSheet)

  const handleClose = useCallback(() => setOpen(false), [])

  const openAddMenu = useCallback(
    (anchor: ContextMenuAnchor) => {
      const personalLibraryItems: ContextMenuItem[] = hasPersonalRecipes
        ? [
            {
              key: 'personalLibrary',
              label: t('addRecipe.fromPersonalLibrary'),
              icon: menuIcons.library,
              onPress: openPersonalLibrary,
            },
          ]
        : []

      const items: ContextMenuItem[] = [
        {
          key: 'importLink',
          label: t('addMenu.importLink'),
          subtitle: t('addMenu.importLinkSubtitle'),
          icon: menuIcons.link,
          onPress: openLinkSheet,
        },
        {
          key: 'takePhoto',
          label: t('addMenu.takePhoto'),
          subtitle: t('addMenu.takePhotoSubtitle'),
          icon: menuIcons.camera,
          onPress: takePhoto,
        },
        {
          key: 'fromPhotos',
          label: t('addMenu.fromPhotos'),
          subtitle: t('addMenu.fromPhotosSubtitle'),
          icon: menuIcons.photo,
          onPress: pickFromLibrary,
        },
        {
          key: 'pasteText',
          label: t('addMenu.pasteText'),
          subtitle: t('addMenu.pasteTextSubtitle'),
          icon: menuIcons.clipboard,
          onPress: openTextSheet,
        },
        ...personalLibraryItems,
        {
          key: 'writeScratch',
          label: t('addMenu.writeScratch'),
          subtitle: t('addMenu.writeScratchSubtitle'),
          icon: menuIcons.compose,
          onPress: writeFromScratch,
        },
      ]

      lightHaptic()
      setOpen(true)
      openMenu({
        anchor,
        cornerAnchored: true,
        wide: true,
        items,
        tip: t('addMenu.tip'),
        accessibilityLabel: t('addMenu.label'),
        banner: hasUrl
          ? {
              icon: menuIcons.clipboard,
              title: t('addMenu.clipboardKicker'),
              subtitle: t('addMenu.clipboardSubtitle'),
              actionLabel: t('addMenu.clipboardImport'),
              onPress: importClipboardLink,
            }
          : undefined,
        onClose: handleClose,
      })
    },
    [
      handleClose,
      hasPersonalRecipes,
      hasUrl,
      importClipboardLink,
      openLinkSheet,
      openMenu,
      openPersonalLibrary,
      openTextSheet,
      pickFromLibrary,
      t,
      takePhoto,
      writeFromScratch,
    ],
  )

  return { openAddMenu }
}
