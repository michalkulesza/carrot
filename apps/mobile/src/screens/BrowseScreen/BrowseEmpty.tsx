import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText, Button } from '../../components/ui'
import { space } from '../../theme'

interface BrowseEmptyProps {
  onAddRecipe: () => void
}

const BrowseEmpty = ({ onAddRecipe }: BrowseEmptyProps) => {
  const { t } = useTranslation()

  return (
    <View style={styles.container}>
      <AppText variant="cardTitle" style={styles.centered}>
        {t('recipes.addFirstRecipe')}
      </AppText>
      <AppText variant="meta" tone="textSecondary" style={styles.centered}>
        {t('recipes.addPrompt')}
      </AppText>
      <Button label={t('recipes.addARecipe')} onPress={onAddRecipe} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { padding: space.xxl, alignItems: 'center', gap: space.md },
  centered: { textAlign: 'center' },
})

export default memo(BrowseEmpty)
