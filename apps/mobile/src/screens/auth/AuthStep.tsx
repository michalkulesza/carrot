import { memo, useMemo, type ReactNode } from 'react'
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { palette, screenGutter, space } from '../../theme'

interface AuthStepProps {
  children: ReactNode
  footer?: ReactNode
  underHeader?: boolean
  centered?: boolean
}

const HEADER_HEIGHT = 44

const AuthStep = ({ children, footer, underHeader, centered }: AuthStepProps) => {
  const insets = useSafeAreaInsets()

  const contentStyle = useMemo(
    () => [
      styles.content,
      {
        paddingTop: insets.top + (underHeader ? HEADER_HEIGHT : 0) + space.xl,
        paddingBottom: insets.bottom + space.xl,
      },
    ],
    [insets.top, insets.bottom, underHeader],
  )

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.root}>
      <ScrollView
        contentContainerStyle={contentStyle}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        {centered ? <View style={styles.centered}>{children}</View> : children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.background },
  content: { flexGrow: 1, paddingHorizontal: screenGutter, gap: space.lg },
  centered: { flex: 1, justifyContent: 'center', gap: space.lg },
  footer: { marginTop: 'auto', gap: space.lg, paddingTop: space.lg },
})

export default memo(AuthStep)
