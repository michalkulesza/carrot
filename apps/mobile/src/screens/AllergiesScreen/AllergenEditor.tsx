import { memo, useCallback, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Stack, useIsFocused } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import type { useAllergenLists } from '@carrot/shared/hooks/useAllergenLists'
import { AppText, EnterSection, Notice, SectionHeader } from '../../components/ui'
import { useEdgeEffectHeader } from '../../hooks/useEdgeEffectHeader'
import { useInsetContentStyle } from '../../hooks/useInsetContentStyle'
import { space } from '../../theme'
import AllergenCheckStatus from './AllergenCheckStatus'
import AllergenListEditor from './AllergenListEditor'
import HouseholdAllergens from './HouseholdAllergens'
import { styles } from './styles'

const CONTENT_PADDING_TOP = space.xs
const CONTENT_PADDING_BOTTOM = space.xxl
const HOUSEHOLD_BLOCK_GAP = space.xxl + space.lg
const RECHECK_POLL_MS = 1_000
const RECHECK_STATUS_KEY = ['allergen-recheck-status', 'allergies-screen']
const PERSONAL_KEY = 'personal'
const HOUSEHOLD_BASE_INDEX = 3

type AllergenLists = ReturnType<typeof useAllergenLists>

interface AllergenEditorProps {
  personal: AllergenLists['personal']
  household: AllergenLists['household']
}

const AllergenEditor = ({ personal, household }: AllergenEditorProps) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const queryClient = useQueryClient()
  const isFocused = useIsFocused()
  const { isOff: isAiOff } = useAiConsent()
  const [checksQueued, setChecksQueued] = useState(false)

  const { data: recheckStatus } = useQuery({
    queryKey: RECHECK_STATUS_KEY,
    queryFn: api.getAllergenRecheckStatus,
    // With AI off the rechecks never run, so there is nothing to poll.
    enabled: checksQueued && !isAiOff,
    refetchInterval: (query) => (isFocused && query.state.data?.done === false ? RECHECK_POLL_MS : false),
  })

  // A new save restarts polling even when an earlier check had already finished.
  const handleChecksQueued = useCallback(() => {
    setChecksQueued(true)
    void queryClient.invalidateQueries({ queryKey: RECHECK_STATUS_KEY })
  }, [queryClient])

  const headerOptions = useEdgeEffectHeader(t('settings.allergiesTitle'))
  const contentStyle = useInsetContentStyle(CONTENT_PADDING_BOTTOM, CONTENT_PADDING_TOP)

  const checkStatus = isAiOff ? (
    <View style={styles.inset}>
      <Notice>
        <AppText variant="meta" tone="allergenText">
          {t('settings.allergenChecksOff')}
        </AppText>
      </Notice>
    </View>
  ) : (
    <AllergenCheckStatus queued={checksQueued} status={recheckStatus ?? null} />
  )

  return (
    <ScrollView style={styles.container} contentContainerStyle={contentStyle} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen options={headerOptions} />

      <AllergenListEditor
        key={PERSONAL_KEY}
        householdId={null}
        allergens={personal}
        noticeKey={household ? 'settings.allergenNoticeMember' : 'settings.allergenNoticePersonal'}
        householdName={household?.name ?? null}
        heading={household ? t('settings.allergenListMine') : null}
        baseIndex={0}
        onChecksQueued={handleChecksQueued}
        afterSummary={checkStatus}
      />

      {household?.canEdit ? (
        <AllergenListEditor
          key={`household:${household.id}`}
          householdId={household.id}
          allergens={household.allergens}
          noticeKey="settings.allergenNoticeHousehold"
          householdName={household.name}
          heading={t('settings.allergenListHousehold', { name: household.name })}
          headingGap={HOUSEHOLD_BLOCK_GAP}
          baseIndex={HOUSEHOLD_BASE_INDEX}
          onChecksQueued={handleChecksQueued}
        />
      ) : null}

      {household && !household.canEdit ? (
        <EnterSection index={HOUSEHOLD_BASE_INDEX}>
          <SectionHeader title={t('settings.allergenListHousehold', { name: household.name })} topGap={HOUSEHOLD_BLOCK_GAP} />
          <HouseholdAllergens name={household.name} allergens={household.allergens} />
        </EnterSection>
      ) : null}
    </ScrollView>
  )
}

export default memo(AllergenEditor)
