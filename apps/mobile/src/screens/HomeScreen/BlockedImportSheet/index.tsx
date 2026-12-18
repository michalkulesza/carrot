import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { BottomSheetView, type BottomSheetModal } from '@gorhom/bottom-sheet'
import { useTranslation } from 'react-i18next'
import type { ImportJob } from '@carrot/shared/types'
import { AppText, Button } from '../../../components/ui'
import { AppSheet } from '../../../components/ui/sheet'
import { useAuth } from '../../../context/AuthContext'
import { space } from '../../../theme'
import { openInSafari } from '../../../utils/openInSafari'
import { canShareFromSafari } from './helpers'
import { useAutoPresent } from './useAutoPresent'

export interface BlockedImportSheetHandle {
  present: (job: ImportJob) => void
}

interface BlockedImportSheetProps {
  ref: Ref<BlockedImportSheetHandle>
  jobs: ImportJob[]
  isFocused: boolean
  onPasteText: (sourceUrl: string | null) => void
}

type Choice = 'open' | 'paste'

const BlockedImportSheet = ({ ref, jobs, isFocused, onPasteText }: BlockedImportSheetProps) => {
  const { t } = useTranslation()
  const { user } = useAuth()
  const sheetRef = useRef<BottomSheetModal>(null)
  const choiceRef = useRef<Choice | null>(null)
  const [job, setJob] = useState<ImportJob | null>(null)
  const userId = user?.id
  const blockedJobs = useMemo(() => jobs.filter((item) => canShareFromSafari(item, userId)), [jobs, userId])
  const isStillBlocked = blockedJobs.some((item) => item.id === job?.id)

  // A second request while the sheet is up keeps the one on screen.
  const present = useCallback((nextJob: ImportJob) => setJob((current) => current ?? nextJob), [])
  useImperativeHandle(ref, () => ({ present }), [present])
  useAutoPresent(blockedJobs, isFocused, present)

  useEffect(() => {
    if (!job) return

    choiceRef.current = null
    sheetRef.current?.present()
  }, [job])

  // The page was shared, or the import was removed, while the sheet was open.
  useEffect(() => {
    if (job && !isStillBlocked) sheetRef.current?.dismiss()
  }, [isStillBlocked, job])

  const close = useCallback(() => sheetRef.current?.dismiss(), [])

  const choose = useCallback(
    (choice: Choice) => {
      choiceRef.current ??= choice
      close()
    },
    [close],
  )
  const handleOpen = useCallback(() => choose('open'), [choose])
  const handlePaste = useCallback(() => choose('paste'), [choose])

  // Acting only once the sheet is gone means repeated taps count once and the next sheet never lands on this one.
  const handleDismiss = useCallback(() => {
    const choice = choiceRef.current
    const sourceUrl = job?.source_url ?? null
    choiceRef.current = null
    setJob(null)

    if (choice === 'paste') onPasteText(sourceUrl)
    if (choice === 'open') openInSafari(sourceUrl).catch(() => Alert.alert(t('importJobs.openLinkFailed')))
  }, [job, onPasteText, t])

  return (
    <AppSheet ref={sheetRef} enableDynamicSizing onDismiss={handleDismiss}>
      <BottomSheetView style={styles.body}>
        <View style={styles.text}>
          <AppText variant="sectionHeading" style={styles.centered} accessibilityRole="header">
            {t('importJobs.blocked.title')}
          </AppText>
          <AppText variant="body" tone="textSecondary" style={styles.centered}>
            {t('importJobs.blocked.body')}
          </AppText>
        </View>
        <View style={styles.actions}>
          <Button size="xl" fullWidth label={t('importJobs.blocked.open')} onPress={handleOpen} />
          <Button size="xl" fullWidth variant="secondary" label={t('importJobs.blocked.later')} onPress={close} />
          <Button size="lg" fullWidth variant="text" label={t('importJobs.blocked.pasteText')} onPress={handlePaste} />
        </View>
      </BottomSheetView>
    </AppSheet>
  )
}

export default BlockedImportSheet

const styles = StyleSheet.create({
  // No safe-area padding: the sheet already floats above the screen edge, and with this much the last button clears the
  // home indicator. That button's own height adds the rest of the visible margin.
  body: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.md, gap: space.xl },
  text: { gap: space.sm },
  centered: { textAlign: 'center' },
  actions: { gap: space.sm },
})
