import { useState } from 'react'
import { ActiveCardContext } from './ActiveCardContext'
import FeatureCaption from './FeatureCaption'
import { FEATURES } from './features'
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery'
import { useFeatureOrbit } from './useFeatureOrbit'

const CARD_CLASS =
  'absolute top-0 left-0 rounded-card shadow-orbit-card will-change-transform select-none data-[active=true]:shadow-orbit-card-active data-[active=true]:ring-3 data-[active=true]:ring-action'

/**
 * Decorative orbit of feature demo cards plus its caption. It renders (and
 * animates) only on desktop widths, so mobile pays nothing for it.
 */
const FeatureOrbit = () => {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [isPaused, setIsPaused] = useState(false)
  const { containerRef, setCardRef, activeIndex, jumpTo } = useFeatureOrbit(
    FEATURES.length,
    isDesktop,
    isPaused
  )

  if (!isDesktop) return null

  return (
    <div ref={containerRef} className="absolute inset-0">
      <div aria-hidden="true" className="absolute inset-0">
        {FEATURES.map(({ key, Card }, index) => (
          <div key={key} ref={setCardRef(index)} className={CARD_CLASS}>
            <ActiveCardContext.Provider value={index === activeIndex}>
              <Card />
            </ActiveCardContext.Provider>
          </div>
        ))}
      </div>
      <FeatureCaption
        activeIndex={activeIndex}
        onSelect={jumpTo}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused((current) => !current)}
      />
    </div>
  )
}

export default FeatureOrbit
