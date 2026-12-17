import { useCallback, useState, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  buildSrcSet,
  PLACEHOLDER_URL,
  proxyUrl,
  type ImageWidth,
} from '../utils/imageUtils'

export type NetworkImageSize = 'thumb' | 'card' | 'hero'

interface SizeConfig {
  widths: readonly ImageWidth[]
  sizes: string
}

// Widths cover 1x and 2x of the rendered box so high-DPR screens stay sharp.
const SIZE_CONFIG: Record<NetworkImageSize, SizeConfig> = {
  thumb: { widths: [160, 320], sizes: '64px' },
  card: {
    widths: [320, 640],
    sizes: '(min-width: 1024px) 320px, (min-width: 640px) 33vw, 50vw',
  },
  hero: { widths: [640, 1280], sizes: '(min-width: 768px) 640px, 100vw' },
}

type ImageState = 'loading' | 'loaded' | 'failed'

// Pages unmount on navigation; images already shown this session start visible
// instead of replaying the skeleton and fade-in when the page remounts.
const loadedSrcs = new Set<string>()

const initialState = (src: string | null | undefined): ImageState => {
  if (!src) return 'failed'

  return loadedSrcs.has(src) ? 'loaded' : 'loading'
}

interface NetworkImageProps {
  /** Original image URL (or an already-proxied path, which is not proxied again). */
  src: string | null | undefined
  /** Requests a resized copy sized for this slot; without it the original is loaded. */
  size?: NetworkImageSize
  /** Overrides the `sizes` attribute of `size` when the slot is not the usual width. */
  sizes?: string
  /** Pass `""` when the image only repeats visible text nearby: its failed state is then hidden from assistive tech. */
  alt: string
  className?: string
  imgClassName?: string
  onError?: (e: SyntheticEvent<HTMLImageElement>) => void
  /** Above-the-fold / hero images: load immediately instead of lazily. */
  eager?: boolean
  /** Intrinsic size when known; lets the browser reserve space before the image loads. */
  width?: number
  height?: number
}

const NetworkImage = ({
  src: rawSrc,
  size,
  sizes,
  alt,
  className = '',
  imgClassName = '',
  onError,
  eager = false,
  width,
  height,
}: NetworkImageProps) => {
  const { t } = useTranslation()
  const src = proxyUrl(rawSrc)
  const config = size ? SIZE_CONFIG[size] : undefined
  const srcSet = config ? buildSrcSet(rawSrc, config.widths) : undefined
  // Set once the resized request fails: retry the original before giving up.
  const [fellBack, setFellBack] = useState(false)
  const useResized = srcSet !== undefined && !fellBack
  const [imageState, setImageState] = useState<ImageState>(() =>
    initialState(src)
  )
  const [prevSrc, setPrevSrc] = useState(src)

  // Reset during render rather than in an effect: a cached image can fire `load`
  // before effects flush, and an effect reset would then leave it hidden forever.
  if (src !== prevSrc) {
    setPrevSrc(src)
    setFellBack(false)
    setImageState(initialState(src))
  }

  const markLoaded = useCallback(() => {
    if (src) loadedSrcs.add(src)
    setImageState('loaded')
  }, [src])

  // Catch images that finished loading before React attached the listener.
  const imgRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) markLoaded()
    },
    [markLoaded]
  )

  const handleError = useCallback(
    (e: SyntheticEvent<HTMLImageElement>) => {
      if (useResized) {
        setFellBack(true)

        return
      }
      if (src) loadedSrcs.delete(src)
      setImageState('failed')
      onError?.(e)
    },
    [onError, src, useResized]
  )

  return (
    <div className={`relative overflow-hidden bg-control ${className}`}>
      {imageState === 'loading' && (
        <div className="absolute inset-0 animate-pulse bg-control-hover motion-reduce:animate-none" />
      )}
      {imageState === 'failed' ? (
        <div
          className="absolute inset-0"
          {...(alt === ''
            ? { 'aria-hidden': true }
            : {
                role: 'img',
                'aria-label': t('a11y.imageUnavailableFor', { name: alt }),
              })}
        >
          {PLACEHOLDER_URL ? (
            <img
              src={PLACEHOLDER_URL}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-control-hover" />
          )}
        </div>
      ) : (
        <img
          ref={imgRef}
          src={src ?? undefined}
          srcSet={useResized ? srcSet : undefined}
          sizes={useResized ? (sizes ?? config?.sizes) : undefined}
          alt={alt}
          width={width}
          height={height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={markLoaded}
          onError={handleError}
          className={`w-full h-full object-cover transition-opacity duration-300 motion-reduce:transition-none ${imageState === 'loaded' ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
        />
      )}
    </div>
  )
}

export default NetworkImage
