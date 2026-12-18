import { memo, useMemo } from 'react'
import { Text, View } from 'react-native'
import { Trans, useTranslation } from 'react-i18next'
import { INTOLERANCE_KEYS, allergenShortLabel } from '@carrot/shared/utils/allergenKeys'
import { AppText, Notice, Pill } from '../../components/ui'
import AllergenSummary from './AllergenSummary'
import { styles } from './styles'
import { useAvoidText } from './useAvoidText'

interface HouseholdAllergensProps {
  name: string
  allergens: string[]
}

/** Read-only view of a household list the person cannot edit. */
const HouseholdAllergens = ({ name, allergens }: HouseholdAllergensProps) => {
  const { t } = useTranslation()
  const avoidText = useAvoidText(allergens)
  const noticeComponents = useMemo(() => ({ b: <Text style={styles.noticeBold} /> }), [])

  return (
    <>
      <View style={styles.inset}>
        <Notice>
          <AppText variant="meta" tone="allergenText">
            <Trans i18nKey="settings.allergenNoticeHousehold" values={{ name }} components={noticeComponents} />
          </AppText>
        </Notice>
      </View>
      <AllergenSummary avoidText={avoidText} />
      <AppText variant="meta" tone="textSecondary" style={styles.hint}>
        {t('settings.householdAllergensHint')}
      </AppText>
      {allergens.length > 0 ? (
        <View style={styles.readOnlyChips}>
          {allergens.map((key) => (
            <Pill
              key={key}
              size="lg"
              label={allergenShortLabel(t, INTOLERANCE_KEYS.includes(key) ? 'intolerances' : 'allergens', key)}
            />
          ))}
        </View>
      ) : null}
    </>
  )
}

export default memo(HouseholdAllergens)
