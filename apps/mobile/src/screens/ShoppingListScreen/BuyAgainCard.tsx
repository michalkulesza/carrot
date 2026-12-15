import { memo, useCallback, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import Svg, { Path } from 'react-native-svg'
import { useBuyAgain } from '@carrot/shared/hooks/useBuyAgain'
import type { BuyAgainSuggestion, ShoppingListItem } from '@carrot/shared/types'
import { AppText } from '../../components/ui'
import Expandable from '../../components/ui/Expandable'
import { palette, radius, screenGutter, space } from '../../theme'
import BuyAgainChip from './BuyAgainChip'

interface BuyAgainCardProps {
  items: ShoppingListItem[]
  instant: boolean
  onAdd: (suggestion: BuyAgainSuggestion) => Promise<unknown>
}

const BADGE_SIZE = 28
const ICON_SIZE = 16
const HEADER_MIN_HEIGHT = 56
const PREVIEW_COUNT = 4
const ICON_PATH = 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7'

const previewOf = (names: string[], hasMore: boolean) => {
  const shown = names.slice(0, PREVIEW_COUNT)
  return `${shown.join(', ')}${hasMore || names.length > shown.length ? '…' : ''}`
}

const BuyAgainCard = ({ items, instant, onAdd }: BuyAgainCardProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const [expanded, setExpanded] = useState(false)
  const { visible, hasAny, add } = useBuyAgain({ items, onAdd })

  const handleToggle = useCallback(() => setExpanded((current) => !current), [])
  const handleAdd = useCallback((suggestion: BuyAgainSuggestion) => void add(suggestion), [add])

  if (!hasAny || visible.length === 0) return null

  const title = t('shoppingList.buyAgain.title')
  const header = (
    <View style={styles.header}>
      <View style={styles.badge}>
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Path d={ICON_PATH} stroke={palette.actionText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <View style={styles.titleColumn}>
        <AppText variant="cardTitle">{title}</AppText>
        {expanded ? null : (
          <AppText variant="tileMeta" tone="textSecondary" numberOfLines={1}>
            {previewOf(visible.map((s) => s.name), false)}
          </AppText>
        )}
      </View>
    </View>
  )

  return (
    <View style={styles.card}>
      <Expandable
        header={header}
        expanded={expanded}
        onToggle={handleToggle}
        accessibilityLabel={title}
        accessibilityHint={t(expanded ? 'shoppingList.buyAgain.collapse' : 'shoppingList.buyAgain.expand')}
      >
        <View style={styles.divider} />
        <AppText variant="tileMeta" tone="textSecondary" style={styles.hint}>{t('shoppingList.buyAgain.hint')}</AppText>
        <View style={styles.chips}>
          {visible.map((suggestion) => (
            <BuyAgainChip
              key={suggestion.name}
              suggestion={suggestion}
              instant={instant || reduceMotion}
              onAdd={handleAdd}
            />
          ))}
        </View>
      </Expandable>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: screenGutter,
    marginTop: space.md,
    paddingTop: space.xs,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    borderRadius: radius.card,
    backgroundColor: palette.card,
    overflow: 'hidden',
  },
  header: { minHeight: HEADER_MIN_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.md },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.tint,
  },
  titleColumn: { flex: 1 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: palette.dividerCard },
  hint: { paddingTop: 6, paddingBottom: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: 6, paddingBottom: 10 },
})

export default memo(BuyAgainCard)
