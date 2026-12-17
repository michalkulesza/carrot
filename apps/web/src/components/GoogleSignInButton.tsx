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
            nonce?: string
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
  /** Button width in px (Google allows 200–400). */
  width?: number
}

const GoogleSignInButton = ({
  onCredential,
  onError,
  width = 328,
}: GoogleSignInButtonProps) => {
  const { i18n } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(() => !!window.google?.accounts?.id)
  const [nonce, setNonce] = useState<string | null>(null)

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
    // Already loaded: `ready` was initialised to true.
    if (window.google?.accounts?.id) return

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

  // The API issues a one-time nonce (and a signed cookie holding it); Google embeds it in the ID
  // token and the sign-in endpoint requires the two to match.
  useEffect(() => {
    if (!ready) return

    const controller = new AbortController()
    fetch('/api/auth/google/nonce', {
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('nonce')

        return res.json() as Promise<{ nonce: string }>
      })
      .then(({ nonce }) => setNonce(nonce))
      .catch(() => {
        if (!controller.signal.aborted) onErrorRef.current()
      })

    return () => controller.abort()
  }, [ready])

  useEffect(() => {
    if (!nonce || !containerRef.current || !window.google) return
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      nonce,
      callback: handleCredentialResponse,
    })
    containerRef.current.innerHTML = ''
    window.google.accounts.id.renderButton(containerRef.current, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      width,
      locale: i18n.language,
      text: 'continue_with',
    })
  }, [nonce, i18n.language, handleCredentialResponse, width])

  if (!GOOGLE_CLIENT_ID) return null

  return <div ref={containerRef} className="flex justify-center" />
}

export default GoogleSignInButton
