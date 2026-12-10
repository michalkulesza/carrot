const RADIUS = 9
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

interface TimerRingProps {
  /** Share of the timer still remaining, from 0 to 1. */
  fraction: number
  paused: boolean
}

const TimerRing = ({ fraction, paused }: TimerRingProps) => {
  const clamped = Math.min(1, Math.max(0, fraction))

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-6 shrink-0 -rotate-90 ${paused ? 'text-ink-tertiary' : 'text-action'}`}
    >
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        className="stroke-line-strong"
      />
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - clamped)}
        className="stroke-current transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
      />
    </svg>
  )
}

export default TimerRing
