import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Alert, PlatformColor, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import type { NativeStackHeaderItemCustom } from '@react-navigation/native-stack'
import { WebView } from 'react-native-webview'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import type { CapturedHtmlPayload, ImportJob } from '@carrot/shared/types'
import { CAPTURE_REJECTED_DETAIL } from '@carrot/shared/utils/challengeDetection'
import { VISIBLE_CAPTURE_SCRIPT, parseCapturedMessage } from '../components/DeviceHtmlCapture/helpers'
import { IconButton } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useAiConsentGuard } from '../hooks/useAiConsentGuard'
import { handleAiConsentError } from '../lib/aiConsentScreen'
import { enqueueImport } from '../utils/enqueueImport'
import { isTimeoutError } from '@carrot/shared/api/errors'

// Keep well under the backend's extraction cap so the page text doesn't blow up route params.
const MAX_EXTRACTED_CHARS = 8000

const EXTRACT_SCRIPT = `
(function() {
  var text = document.body ? document.body.innerText : '';
  window.ReactNativeWebView.postMessage(text.slice(0, ${MAX_EXTRACTED_CHARS}));
})();
true;
`

const WebViewImportScreen = () => {
  const { url, jobId } = useLocalSearchParams<{ url?: string; jobId?: string }>()
  const navigation = useNavigation()
  const router = useRouter()
  const { t } = useTranslation()
  const { user } = useAuth()
  const { ensureAiConsent } = useAiConsentGuard()
  const api = useApiClient()
  const qc = useQueryClient()
  const webViewRef = useRef<WebView>(null)
  const [pageLoaded, setPageLoaded] = useState(false)
  const [extracting, setExtracting] = useState(false)

  const submitCapture = useMutation({
    mutationFn: (payload: CapturedHtmlPayload) => api.submitCapturedHtml(jobId ?? '', payload),
    onSuccess: (job) => {
      qc.setQueryData<ImportJob[]>(['importJobs'], (jobs = []) => jobs.map((item) => (item.id === job.id ? job : item)))
    },
  })

  const handleExtract = useCallback(() => {
    if (extracting || !ensureAiConsent()) return
    setExtracting(true)
    webViewRef.current?.injectJavaScript(jobId ? VISIBLE_CAPTURE_SCRIPT : EXTRACT_SCRIPT)
  }, [extracting, ensureAiConsent, jobId])

  const handleCaptureMessage = useCallback(
    async (data: string) => {
      const payload = parseCapturedMessage(data)
      if (!payload || !jobId) {
        setExtracting(false)
        return
      }
      try {
        await submitCapture.mutateAsync(payload)
        router.back()
      } catch (err) {
        if (err instanceof Error && err.message === CAPTURE_REJECTED_DETAIL) {
          router.back()
          return
        }
        setExtracting(false)
        if (handleAiConsentError(err)) return

        Alert.alert(t('addRecipe.importFailed'), t('importJobs.captureFailed'))
      }
    },
    [jobId, submitCapture, router, t]
  )

  const handleMessage = useCallback(
    async (event: { nativeEvent: { data: string } }) => {
      if (jobId) {
        await handleCaptureMessage(event.nativeEvent.data)
        return
      }
      const text = event.nativeEvent.data.trim()
      if (!text) {
        setExtracting(false)
        return
      }
      try {
        await enqueueImport(api, qc, 'text', { text }, user)
        router.replace('/(tabs)/home')
      } catch (err) {
        setExtracting(false)
        if (handleAiConsentError(err)) return

        Alert.alert(t('addRecipe.importFailed'), isTimeoutError(err) ? t('common.requestTimedOut') : errorMessage(err, t, 'importJobs.enqueueFailed'))
      }
    },
    [api, qc, router, t, jobId, handleCaptureMessage, user]
  )

  useLayoutEffect(() => {
    const extractItem: NativeStackHeaderItemCustom = {
      type: 'custom',
      hidesSharedBackground: true,
      element: (
        <IconButton
          variant="frosted"
          icon="checkmark"
          loading={extracting}
          disabled={!pageLoaded}
          accessibilityLabel={t('addRecipe.useThisPage')}
          onPress={handleExtract}
        />
      ),
    }

    navigation.setOptions({
      title: t('addRecipe.webviewTitle'),
      unstable_headerRightItems: () => [extractItem],
    })
  }, [navigation, t, pageLoaded, extracting, handleExtract])

  if (!url) return null

  return (
    <View style={styles.flex}>
      <View style={styles.hintBar}>
        <Text style={styles.hintText}>{t('addRecipe.webviewHint')}</Text>
      </View>
      <WebView
        ref={webViewRef}
        source={{ uri: url }}
        style={styles.flex}
        onLoadEnd={() => setPageLoaded(true)}
        onMessage={handleMessage}
        accessibilityLabel={t('addRecipe.webviewTitle')}
        // Never set `incognito` here — it forces a non-persistent WKWebsiteDataStore/
        // CookieManager session, which would make the user log in again on every import.
        // Leaving it unset (with cacheEnabled, the default) keeps logins on-disk and
        // shared across app launches, so a site only needs to be logged into once.
        cacheEnabled
      />
    </View>
  )
}

export default WebViewImportScreen

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hintBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: PlatformColor('secondarySystemBackground') as unknown as string,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PlatformColor('separator') as unknown as string,
  },
  hintText: {
    fontSize: 13,
    lineHeight: 18,
    color: PlatformColor('secondaryLabel') as unknown as string,
  },
})
