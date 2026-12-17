import { useEffect, useRef, useState } from 'react'
import {
  IMPORT_PROGRESS_CREEP_MS,
  IMPORT_PROGRESS_REACH_MS,
} from '@carrot/shared/utils/importProgress'
import { REDUCED_MOTION_QUERY } from '../Auth/FeatureOrbit/useMediaQuery'
import { useMediaQuery } from '../../hooks/useMediaQuery'

interface CreepingProgressBarProps {
  reached: number
  creepTarget: number
  label: string
}

interface FillState {
  width: number
  durationMs: number
}

const CreepingProgressBar = ({
  reached,
  creepTarget,
  label,
}: CreepingProgressBarProps) => {
  const reduceMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const [fill, setFill] = useState<FillState>({ width: 0, durationMs: 0 })
  const highestReached = useRef(0)

  useEffect(() => {
    if (reached < highestReached.current) return
    highestReached.current = reached

    // Commits the previous fill first so the width change animates via the CSS transition.
    setFill({
      width: reached,
      durationMs: reduceMotion ? 0 : IMPORT_PROGRESS_REACH_MS,
    })
    if (reduceMotion) return

    const timeout = window.setTimeout(
      () =>
        setFill({ width: creepTarget, durationMs: IMPORT_PROGRESS_CREEP_MS }),
      IMPORT_PROGRESS_REACH_MS
    )

    return () => window.clearTimeout(timeout)
  }, [reached, creepTarget, reduceMotion])

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(reached * 100)}
      className="h-1 overflow-hidden rounded-full bg-control-hover"
    >
      <div
        className="h-full rounded-full bg-action ease-out transition-[width]"
        style={{
          width: `${fill.width * 100}%`,
          transitionDuration: `${fill.durationMs}ms`,
        }}
      />
    </div>
  )
}

export default CreepingProgressBar
