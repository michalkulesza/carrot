import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { analytics } from '@carrot/shared/analytics'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import {
  APP_STORE_URL,
  GET_APP_PHOTO_SRC,
  PHONE_MEDIA_QUERY,
  readGetAppDismissed,
  shouldShowGetApp,
  writeGetAppDismissed,
} from './getAppScreen'

const ZOOM_DURATION_MS = 16000

const DownloadIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="flex-none"
  >
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
)

const BrandMark = () => (
  <div className="flex items-center gap-2">
    <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-gradient-to-br from-[#E3773C] to-[#CF6528] shadow-[0_8px_18px_-8px_rgba(207,101,40,0.9)]">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11" />
      </svg>
    </span>
    <span className="text-[21px] font-extrabold tracking-[-0.02em] text-white">
      carrot
    </span>
  </div>
)

const PhotoBackdrop = () => {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = ref.current
    if (!element || !GET_APP_PHOTO_SRC) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animation = element.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }],
      {
        duration: ZOOM_DURATION_MS,
        easing: 'ease-in-out',
        iterations: Infinity,
        direction: 'alternate',
      }
    )

    return () => animation.cancel()
  }, [])

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-get-app-backdrop"
    >
      {GET_APP_PHOTO_SRC && (
        <div
          ref={ref}
          className="absolute inset-0 bg-cover bg-position-[50%_35%] bg-no-repeat"
          style={{ backgroundImage: `url(${GET_APP_PHOTO_SRC})` }}
        />
      )}
      <div className="absolute inset-0 bg-get-app-scrim" />
    </div>
  )
}

const GetAppScreen = () => {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [dismissed, setDismissed] = useState(readGetAppDismissed)
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY)
  const visible = isPhone && shouldShowGetApp(pathname, dismissed)
  const shownRef = useRef(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!visible) {
      shownRef.current = false

      return
    }
    if (shownRef.current) return
    shownRef.current = true
    analytics.track('get_app_shown', {})
  }, [visible])

  const handleContinue = () => {
    if (dismissed) return
    writeGetAppDismissed()
    setDismissed(true)
    analytics.track('get_app_continued_in_browser', {})
  }

  const handleStoreClick = () => {
    analytics.track('get_app_store_clicked', {})
  }

  // Escape means "continue in the browser", the same as the button.
  useDialogFocus(dialogRef, { isOpen: visible, onClose: handleContinue })

  if (!visible) return null

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-app-title"
      className="fixed inset-0 z-fullscreen overflow-hidden text-white md:hidden"
    >
      <PhotoBackdrop />
      <div className="absolute left-6 top-[max(1.5rem,calc(env(safe-area-inset-top)+1rem))]">
        <BrandMark />
      </div>
      <div className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5 rounded-[30px] bg-[rgba(30,22,17,0.55)] px-5 pb-[18px] pt-[22px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] backdrop-blur-[22px] backdrop-saturate-[1.4]">
        <h1
          id="get-app-title"
          className="text-balance text-[30px] font-extrabold leading-[1.08] tracking-[-0.03em]"
        >
          {t('getApp.title')}
        </h1>
        <p className="text-[15px] leading-[1.45] text-white/75">
          {t('getApp.pitch')}
        </p>
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleStoreClick}
          className="mt-1 flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-white text-[#1C1C1E] transition-colors hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
        >
          <DownloadIcon />
          <span className="flex flex-col leading-[1.1]">
            <span className="text-[11px] opacity-70">
              {t('getApp.downloadOn')}
            </span>
            <span className="text-base font-bold">App Store</span>
          </span>
          <span className="sr-only">({t('a11y.opensInNewTab')})</span>
        </a>
        <button
          type="button"
          onClick={handleContinue}
          className="cursor-pointer rounded-xl pb-1 pt-2 text-center text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
        >
          {t('getApp.continueInBrowser')}
        </button>
      </div>
    </div>
  )
}

export default GetAppScreen
