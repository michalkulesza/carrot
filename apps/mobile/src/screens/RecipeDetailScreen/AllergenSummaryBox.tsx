import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import type { RecipeOut, SaveComponent } from '@carrot/shared/types'
import { allergenShortLabel } from '@carrot/shared/utils/allergenKeys'
import { useAnnounce } from '../../hooks/useAnnounce'
import { palette, useMotion } from '../../theme'
import { collectMatchedAllergens } from './helpers'
import { styles } from './styles'

const ICON_SIZE = 18

interface AllergenSummaryBoxProps {
  recipeId: string
  components: SaveComponent[]
  activeAllergens: string[]
  status: RecipeOut['allergen_status']
  /** AI is off: the recipe was never checked, so it must not read as "no allergens" or spin forever. */
  notChecked: boolean
}

const AllergenSummaryBox = ({ recipeId, components, activeAllergens, status, notChecked }: AllergenSummaryBoxProps) => {
  const { t } = useTranslation()
  const { fade, exiting } = useMotion()
  const checking = status === 'checking' && !notChecked
  const uncertain = status === 'uncertain'
  const wasCheckingRef = useRef(checking)
  const [checkFinished, setCheckFinished] = useState(false)

  useEffect(() => {
    if (wasCheckingRef.current && !checking) setCheckFinished(true)
    wasCheckingRef.current = checking
  }, [checking])

  useAnnounce(checkFinished ? t('recipes.allergenCheckDone') : null)

  useEffect(() => {
    if (checking) trackAllergenCheckingSeen(recipeId, 'recipe')
  }, [checking, recipeId])

  const allergenNames = useMemo(
    () =>
      collectMatchedAllergens(components, activeAllergens).map((allergen) =>
        allergenShortLabel(t, 'allergens', allergen).toLowerCase(),
      ),
    [components, activeAllergens, t],
  )

  if (allergenNames.length === 0 && !uncertain && !checking && !notChecked) return null

  const incompleteTitle = notChecked
    ? t('recipes.allergenNotCheckedTitle')
    : checking
      ? t('recipes.allergenSummaryCheckingTitle')
      : t('recipes.allergenSummaryIncompleteTitle')
  const title =
    allergenNames.length > 0 ? t('recipes.allergenSummaryContains', { allergens: allergenNames.join(', ') }) : incompleteTitle
  const body = notChecked
    ? t('recipes.allergenNotChecked')
    : checking
      ? t('recipes.allergenSummaryChecking')
      : uncertain
        ? t('recipes.allergenSummaryIncomplete')
        : null
  const accessibilityLabel = [title, body].filter(Boolean).join('. ')

  return (
    <Animated.View
      style={styles.allergenBox}
      entering={fade}
      exiting={exiting}
      accessible
      accessibilityLabel={accessibilityLabel}
    >
      <View style={styles.allergenBoxIcon}>
        <SymbolView name="exclamationmark.triangle" size={ICON_SIZE} tintColor={palette.allergenText} />
      </View>
      <View style={styles.allergenBoxTexts}>
        <Text style={styles.allergenBoxTitle}>{title}</Text>
        {body ? <Text style={styles.allergenBoxBody}>{body}</Text> : null}
      </View>
    </Animated.View>
  )
}

export default memo(AllergenSummaryBox)
