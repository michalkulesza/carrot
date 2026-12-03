interface CountPillProps {
  count: number
}

const CountPill = ({ count }: CountPillProps) =>
  count > 0 ? (
    <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-control px-1.5 text-[11px] font-semibold normal-case tracking-normal text-ink-secondary tabular-nums">
      {count}
    </span>
  ) : null

export default CountPill
