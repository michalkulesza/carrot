import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ui'
import { palette, space } from '../../theme'

const OrDivider = () => {
  const { t } = useTranslation()

  return (
    <View style={styles.row} accessible={false}>
      <View style={styles.line} />
      <AppText variant="meta" tone="textTertiary">
        {t('auth.orDivider')}
      </AppText>
      <View style={styles.line} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.dividerCard },
})

export default memo(OrDivider)
