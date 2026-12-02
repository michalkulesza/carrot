import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import type { MealPlanEntry } from '@carrot/shared/types'
import { palette, radius, type RadiusKey } from '../theme'
import QuickMealPattern from './QuickMealPattern'
import { Thumbnail } from './ui'

export const DISH_THUMB_SIZE = 48

type DishThumbVariant = 'row' | 'chip'

const VARIANTS: Record<DishThumbVariant, { size: number; glyphSize: number; radiusKey: RadiusKey }> = {
  row: { size: DISH_THUMB_SIZE, glyphSize: 24, radiusKey: 'thumb' },
  chip: { size: 28, glyphSize: 14, radiusKey: 'chipThumb' },
}

interface QuickMealThumbProps {
  size: number
  glyphSize: number
  radiusKey: RadiusKey
  tone: 'tinted' | 'plain'
}

export const QuickMealThumb = memo(({ size, glyphSize, radiusKey, tone }: QuickMealThumbProps) => {
  const boxStyle = [
    styles.quickThumb,
    tone === 'tinted' ? styles.quickThumbTinted : styles.quickThumbPlain,
    { width: size, height: size, borderRadius: radius[radiusKey] },
  ]

  return (
    <View style={boxStyle}>
      <SymbolView name="fork.knife" size={glyphSize} weight="semibold" tintColor={palette.actionText} />
    </View>
  )
})

interface DishThumbProps {
  entry: MealPlanEntry
  variant?: DishThumbVariant
}

interface QuickMealPatternThumbProps {
  name: string
  size: number
  radiusKey: RadiusKey
}

export const QuickMealPatternThumb = memo(({ name, size, radiusKey }: QuickMealPatternThumbProps) => {
  const boxStyle = [styles.patternThumb, { width: size, height: size, borderRadius: radius[radiusKey] }]

  return (
    <View style={boxStyle}>
      <QuickMealPattern name={name} width={size} height={size} />
    </View>
  )
})

const DishThumb = ({ entry, variant = 'row' }: DishThumbProps) => {
  const { size, glyphSize, radiusKey } = VARIANTS[variant]

  if (!entry.recipe && variant === 'row') {
    return <QuickMealPatternThumb name={entry.text ?? ''} size={size} radiusKey={radiusKey} />
  }

  if (!entry.recipe) {
    return <QuickMealThumb size={size} glyphSize={glyphSize} radiusKey={radiusKey} tone="tinted" />
  }

  return <Thumbnail url={entry.recipe.thumbnail_url} size={size} radiusKey={radiusKey} />
}

const styles = StyleSheet.create({
  patternThumb: { overflow: 'hidden' },
  quickThumb: { alignItems: 'center', justifyContent: 'center' },
  quickThumbTinted: { backgroundColor: palette.tint },
  quickThumbPlain: { backgroundColor: palette.onImage },
})

export default memo(DishThumb)
