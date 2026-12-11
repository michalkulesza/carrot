const InsightsSkeleton = () => (
  <div
    className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none"
    aria-hidden="true"
    data-testid="insights-skeleton"
  >
    <div className="flex gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[62px] flex-1 rounded-xl bg-surface-card" />
      ))}
    </div>
    <div className="h-6 rounded-[3px] bg-control" />
    {[0, 1].map((section) => (
      <div key={section} className="flex flex-col gap-2">
        <div className="h-3 w-24 rounded bg-control" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="h-2.5 rounded-[5px] bg-bar-track" />
        ))}
      </div>
    ))}
  </div>
)

export default InsightsSkeleton
