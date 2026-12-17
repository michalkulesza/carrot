import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const GOOGLE_CLIENT_ID =
  (import.meta as unknown as { env: Record<string, string> }).env
    .VITE_GOOGLE_CLIENT_ID ?? ''

const GOOGLE_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

interface GoogleCredentialResponse {
  credential: string
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: GoogleCredentialResponse) => void
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void
        }
      }
    }
  }
}

interface GoogleSignInButtonProps {
  onCredential: (idToken: string) => void
  onError: () => void
}

const GoogleSignInButton = ({
  onCredential,
  onError,
}: GoogleSignInButtonProps) => {
  const { i18n } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  // Refs avoid re-running the load-poll/init effects on new callback identities.
  const onCredentialRef = useRef(onCredential)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onCredentialRef.current = onCredential
    onErrorRef.current = onError
  })

  // The Identity script loads only when a sign-in button mounts, not on every page.
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    if (window.google?.accounts?.id) {
      setReady(true)

      return
    }

    let cancelled = false
    let attempts = 0
    let pollTimer: ReturnType<typeof setTimeout> | undefined

    if (!document.querySelector(`script[src="${GOOGLE_SCRIPT_SRC}"]`)) {
      const script = document.createElement('script')
      script.src = GOOGLE_SCRIPT_SRC
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }

    const poll = () => {
      if (cancelled) return
      if (window.google?.accounts?.id) {
        setReady(true)

        return
      }
      attempts += 1
      if (attempts > 100) {
        onErrorRef.current()

        return
      }
      pollTimer = setTimeout(poll, 100)
    }
    poll()

    return () => {
      cancelled = true
      clearTimeout(pollTimer)
    }
  }, [])

  const handleCredentialResponse = useCallback(
    (response: GoogleCredentialResponse) => {
      if (response.credential) {
        onCredentialRef.current(response.credential)
      } else {
        onErrorRef.current()
      }
    },
    []
  )

  useEffect(() => {
    if (!ready || !containerRef.current || !window.google) return
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleCredentialResponse,
    })
    containerRef.current.innerHTML = ''
    window.google.accounts.id.renderButton(containerRef.current, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      width: 328,
      locale: i18n.language,
      text: 'continue_with',
    })
  }, [ready, i18n.language, handleCredentialResponse])

  if (!GOOGLE_CLIENT_ID) return null

  return <div ref={containerRef} className="flex justify-center" />
}

export default GoogleSignInButton
