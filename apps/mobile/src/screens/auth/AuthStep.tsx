import { memo, type ReactNode } from 'react'
import { KeyboardAvoidingView, StyleSheet } from 'react-native'
import { GlassCard } from '../../components/ui'
import { sheetInset } from '../../theme'

const AuthStep = ({ children }: { children: ReactNode }) => (
  <KeyboardAvoidingView behavior="padding" style={styles.root}>
    <GlassCard>{children}</GlassCard>
  </KeyboardAvoidingView>
)

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', padding: sheetInset },
})

export default memo(AuthStep)
