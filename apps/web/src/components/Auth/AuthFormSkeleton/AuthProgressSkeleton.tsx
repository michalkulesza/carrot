import { useTranslation } from 'react-i18next'

const STEPS = [1, 2, 3]

interface AuthProgressSkeletonProps {
  step: number
}

/** Visual copy of SignupProgress without its progressbar role (the region announces loading). */
const AuthProgressSkeleton = ({ step }: AuthProgressSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5">
        {STEPS.map((number) => (
          <span
            key={number}
            className={`h-1.25 flex-1 rounded-full ${number <= step ? 'bg-action' : 'bg-control'}`}
          />
        ))}
      </div>
      <span className="text-xs font-extrabold uppercase tracking-[.07em] text-ink-tertiary">
        {t('auth.stepOf', { current: step, total: STEPS.length })}
      </span>
    </div>
  )
}

export default AuthProgressSkeleton
