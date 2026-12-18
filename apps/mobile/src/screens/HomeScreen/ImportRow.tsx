import { memo, useCallback, useMemo, useRef } from 'react'
import { Pressable, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { ImportJob } from '@carrot/shared/types'
import { getImportProgress } from '@carrot/shared/utils/importProgress'
import { getKnownImportSource } from '@carrot/shared/utils/importSource'
import { AppText, IconCircle, ProgressBar, Thumbnail } from '../../components/ui'
import { useMotion } from '../../theme'
import { getSourceLabel } from './helpers'
import { styles } from './styles'
import { useImportJobActions, type ImportJobActions } from './useImportJobActions'

interface ImportRowProps {
  job: ImportJob
  actions: ImportJobActions
  duplicateThumbnailUrl: string | null
}

const ATTENTION_BADGE_SIZE = 28

const getThumbnailGlyph = (job: ImportJob, isFailedCard: boolean) => {
  if (isFailedCard) return { glyph: 'exclamationmark', tone: 'error' } as const
  if (job.status === 'succeeded') return { glyph: 'checkmark', tone: 'success' } as const

  return { glyph: 'arrow.down', tone: 'tint' } as const
}

const ImportRow = ({ job, actions, duplicateThumbnailUrl }: ImportRowProps) => {
  const { t } = useTranslation()
  const { title, isFailedCard, isDuplicate, handleMenu, handleExplainBlocked } = useImportJobActions(job, actions)
  const { fade, exiting } = useMotion()
  const rowRef = useRef<View>(null)
  const openMenu = useCallback(() => {
    if (!handleMenu) return
    rowRef.current?.measureInWindow((x, y, width, height) => handleMenu({ x, y, width, height }))
  }, [handleMenu])

  const { glyph, tone } = getThumbnailGlyph(job, isFailedCard)
  const knownSource = job.source_url ? getKnownImportSource(job.source_url) : null
  const sourceLabel = knownSource ? t(`addRecipe.source.${knownSource}`) : getSourceLabel(job.source_url)
  const isInProgress = !isFailedCard && job.status !== 'succeeded'
  const isPlainFailure = isFailedCard && !isDuplicate
  const thumbnailUrl = isDuplicate ? duplicateThumbnailUrl : null
  const badgeTone = isDuplicate ? 'attention' : 'error'
  const progress = useMemo(() => getImportProgress(job), [job])
  const linkingLabel = isInProgress && progress?.step === 'linking' ? t('importJobs.progress.linking') : null
  const subtitle = linkingLabel ?? sourceLabel
  const baseLabel = job.source_url ?? title
  const inProgressLabel = linkingLabel ? `${baseLabel}. ${linkingLabel}` : baseLabel
  const rowLabel = isFailedCard ? `${t('home.imports.needsAttention')}. ${title}` : inProgressLabel
  const isTappable = isFailedCard || isInProgress
  const rowHint = isTappable && handleMenu ? t('home.imports.showOptions') : undefined

  return (
    <Pressable
      ref={rowRef}
      collapsable={false}
      style={styles.importRow}
      onPress={isTappable ? (handleExplainBlocked ?? openMenu) : undefined}
      onLongPress={openMenu}
      delayLongPress={500}
      accessibilityRole="button"
      accessibilityLabel={rowLabel}
      accessibilityHint={rowHint}
    >
      <Animated.View key={glyph} entering={fade}>
        <Thumbnail url={thumbnailUrl} size="xs" radiusKey="control" glyph={glyph} tone={tone} />
      </Animated.View>
      <View style={styles.importRowText}>
        <AppText variant="rowTitle" tone={isPlainFailure ? 'error' : 'ink'} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="tileMeta" tone="textTertiary" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
        {isInProgress ? (
          <Animated.View entering={fade} exiting={exiting} style={styles.importProgress}>
            <ProgressBar value={progress?.reached} creepTo={progress?.creepTarget} />
          </Animated.View>
        ) : null}
      </View>
      {isFailedCard ? (
        <Animated.View entering={fade} exiting={exiting}>
          <IconCircle icon="exclamationmark" tone={badgeTone} size={ATTENTION_BADGE_SIZE} />
        </Animated.View>
      ) : null}
    </Pressable>
  )
}

export default memo(ImportRow)
