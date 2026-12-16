import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { Announcements, DndContextProps } from '@dnd-kit/core'

type DndAccessibility = NonNullable<DndContextProps['accessibility']>

/**
 * dnd-kit's built-in screen reader texts are English. Pass this to every `DndContext`'s
 * `accessibility` prop to speak the instructions and drag announcements in the app's language.
 *
 * `describe` turns a draggable or droppable id into words ("Milk", "Produce"); it falls back to
 * the raw id when it returns nothing.
 */
export const useDndAccessibility = (
  describe: (id: string) => string | undefined
): DndAccessibility => {
  const { t } = useTranslation()

  return useMemo(() => {
    const name = (id: string | number) => describe(String(id)) ?? String(id)
    const announcements: Announcements = {
      onDragStart: ({ active }) =>
        t('a11y.dnd.pickedUp', { name: name(active.id) }),
      onDragOver: ({ active, over }) =>
        over
          ? t('a11y.dnd.movedOver', {
              name: name(active.id),
              target: name(over.id),
            })
          : t('a11y.dnd.movedOverNothing', { name: name(active.id) }),
      onDragEnd: ({ active, over }) =>
        over
          ? t('a11y.dnd.dropped', {
              name: name(active.id),
              target: name(over.id),
            })
          : t('a11y.dnd.droppedNothing', { name: name(active.id) }),
      onDragCancel: ({ active }) =>
        t('a11y.dnd.cancelled', { name: name(active.id) }),
    }

    return {
      announcements,
      screenReaderInstructions: { draggable: t('a11y.dnd.instructions') },
    }
  }, [describe, t])
}
