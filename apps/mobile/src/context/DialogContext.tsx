import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, Platform } from 'react-native'
import { useTranslation } from 'react-i18next'
import PromptSheet from '../components/dialogs/PromptSheet'
import type { PromptFn, PromptOptions } from '../components/dialogs/types'

interface DialogContextValue {
  prompt: PromptFn
}

const DialogContext = createContext<DialogContextValue | null>(null)

const useDialogContext = () => {
  const context = useContext(DialogContext)
  if (!context) throw new Error('DialogProvider is missing')

  return context
}

export const usePrompt = () => useDialogContext().prompt

export const DialogProvider = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation()
  const [promptRequest, setPromptRequest] = useState<PromptOptions | null>(null)
  const promptResolverRef = useRef<((value: string | null) => void) | null>(null)
  const promptOpenRef = useRef(false)

  const promptIOS = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolve) => {
        const buttons = [
          { text: t('common.cancel'), style: 'cancel' as const, onPress: () => resolve(null) },
          {
            text: options.confirmLabel ?? t('common.ok'),
            style: options.destructive ? ('destructive' as const) : ('default' as const),
            onPress: (text?: string) => resolve(text ?? ''),
          },
        ]

        Alert.prompt(
          options.title,
          options.message,
          buttons,
          options.secure ? 'secure-text' : 'plain-text',
          options.defaultValue ?? '',
          options.keyboardType,
        )
      }),
    [t],
  )

  const prompt = useCallback<PromptFn>(
    async (options) => {
      if (promptOpenRef.current) return null
      promptOpenRef.current = true

      if (Platform.OS === 'ios') {
        try {
          return await promptIOS(options)
        } finally {
          promptOpenRef.current = false
        }
      }

      return new Promise<string | null>((resolve) => {
        promptResolverRef.current = resolve
        setPromptRequest(options)
      })
    },
    [promptIOS],
  )

  const handlePromptSettled = useCallback((value: string | null) => {
    const resolve = promptResolverRef.current
    promptResolverRef.current = null
    promptOpenRef.current = false
    setPromptRequest(null)
    resolve?.(value)
  }, [])

  const value = useMemo(() => ({ prompt }), [prompt])

  return (
    <DialogContext.Provider value={value}>
      {children}
      {promptRequest ? <PromptSheet request={promptRequest} onSettled={handlePromptSettled} /> : null}
    </DialogContext.Provider>
  )
}
