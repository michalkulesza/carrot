import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText, Button } from '../ui'
import { useSheetBottomPadding } from '../ui/useSheetBottomPadding'
import SheetInput from './SheetInput'
import { styles } from './styles'

interface TextSheetProps {
  text: string
  loading: boolean
  onTextChange: (value: string) => void
  onPaste: () => void
  onImport: () => void
}

const TextSheet = ({ text, loading, onTextChange, onPaste, onImport }: TextSheetProps) => {
  const { t } = useTranslation()
  const paddingBottom = useSheetBottomPadding()
  const hasText = text.trim().length > 0

  return (
    <View style={[styles.sheetBody, { paddingBottom }]}>
      <AppText variant="bodyLarge" style={styles.sheetTitle}>
        {t('addRecipe.methodText')}
      </AppText>

      <SheetInput
        variant="area"
        value={text}
        onChangeText={onTextChange}
        placeholder={t('addRecipe.textPlaceholder')}
        autoCapitalize="sentences"
        autoCorrect
        accessibilityLabel={t('addRecipe.methodText')}
      />

      <View style={styles.pasteRow}>
        <Button variant="secondary" size="lg" icon="doc.on.clipboard" label={t('addRecipe.paste')} onPress={onPaste} />
      </View>

      <Button
        size="xl"
        fullWidth
        label={t('addRecipe.import')}
        onPress={onImport}
        disabled={!hasText}
        loading={loading}
      />
    </View>
  )
}

export default TextSheet
