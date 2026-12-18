import { memo, useMemo, type ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Trans, useTranslation } from 'react-i18next'
import { ALLERGEN_KEYS, INTOLERANCE_KEYS } from '@carrot/shared/utils/allergenKeys'
import { AppText, EnterSection, Notice, SectionHeader } from '../../components/ui'
import AllergenSummary from './AllergenSummary'
import ChipGroup from './ChipGroup'
import { styles } from './styles'
import { useAllergenSelection } from './useAllergenSelection'
import { useAvoidText } from './useAvoidText'

interface AllergenListEditorProps {
  householdId: string | null
  allergens: string[]
  noticeKey: string
  householdName: string | null
  /** Heading naming the list; null when the person has a single list. */
  heading: string | null
  headingGap?: number
  baseIndex: number
  onChecksQueued: () => void
  /** Rendered right after the summary (the shared recheck status). */
  afterSummary?: ReactNode
}

const AllergenListEditor = ({
  householdId,
  allergens,
  noticeKey,
  householdName,
  heading,
  headingGap,
  baseIndex,
  onChecksQueued,
  afterSummary,
}: AllergenListEditorProps) => {
  const { t } = useTranslation()
  const { selected, toggle } = useAllergenSelection({ householdId, allergens, onChecksQueued })

  const avoidText = useAvoidText(selected)
  const noticeComponents = useMemo(() => ({ b: <Text style={styles.noticeBold} /> }), [])

  return (
    <>
      <EnterSection index={baseIndex}>
        {heading ? <SectionHeader title={heading} topGap={headingGap} /> : null}
        <View style={styles.inset}>
          <Notice>
            <AppText variant="meta" tone="allergenText">
              <Trans i18nKey={noticeKey} values={{ name: householdName }} components={noticeComponents} />
            </AppText>
          </Notice>
        </View>
      </EnterSection>

      <EnterSection index={baseIndex + 1}>
        <AllergenSummary avoidText={avoidText} />
        {afterSummary}
      </EnterSection>

      <EnterSection index={baseIndex + 2}>
        <ChipGroup
          title={t('settings.allergensEu14')}
          namespace="allergens"
          keys={ALLERGEN_KEYS}
          selected={selected}
          listLabel={heading ?? undefined}
          onToggle={toggle}
        />
        <ChipGroup
          title={t('settings.intolerances')}
          namespace="intolerances"
          keys={INTOLERANCE_KEYS}
          selected={selected}
          listLabel={heading ?? undefined}
          onToggle={toggle}
        />
      </EnterSection>
    </>
  )
}

export default memo(AllergenListEditor)
