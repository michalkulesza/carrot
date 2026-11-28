import { useCallback, useMemo } from 'react'
import { StyleSheet, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native'
import type { TaxonomyGroup } from '@carrot/shared/taxonomy'

export interface TaxonomyOptionsProps {
  group: TaxonomyGroup
  selected: readonly string[]
  counts?: Record<string, number>
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

export interface OptionItem {
  slug: string
  selected: boolean
  count: number | undefined
  disabled: boolean
}

export interface TaxonomyOptionProps extends OptionItem {
  group: TaxonomyGroup
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

export const DISABLED_OPACITY = 0.4
export const PRESSED_OPACITY = 0.85

const optionStyles = StyleSheet.create({
  disabled: { opacity: DISABLED_OPACITY },
  pressed: { opacity: PRESSED_OPACITY },
})

export const toOptionItem = (slug: string, selected: boolean, counts: Record<string, number> | undefined): OptionItem => {
  const count = counts?.[slug]

  return { slug, selected, count, disabled: count === 0 && !selected }
}

export const useOptionItems = (
  slugs: readonly string[],
  selected: readonly string[],
  counts: Record<string, number> | undefined,
) => useMemo(() => slugs.map((slug) => toOptionItem(slug, selected.includes(slug), counts)), [slugs, selected, counts])

export const useOptionPressableStyle = (baseStyle: StyleProp<ViewStyle>, disabled: boolean) =>
  useCallback(
    ({ pressed }: PressableStateCallbackType) => [
      baseStyle,
      disabled && optionStyles.disabled,
      pressed && optionStyles.pressed,
    ],
    [baseStyle, disabled],
  )

export const useCheckedAccessibilityState = (checked: boolean, disabled: boolean) =>
  useMemo(() => ({ checked, disabled }), [checked, disabled])
