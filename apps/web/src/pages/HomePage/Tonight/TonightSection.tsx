import { useNextMealPlanDay } from '@carrot/shared/hooks/useNextMealPlanDay'
import SectionError from '../SectionError'
import { pickTonight } from '../helpers'
import TonightCard from './TonightCard'
import TonightEmpty from './TonightEmpty'
import TonightSkeleton from './TonightSkeleton'

interface TonightSectionProps {
  weekStartDay: number
}

/** The next planned day: today's first dish, or the next day that has one. */
const TonightSection = ({ weekStartDay }: TonightSectionProps) => {
  const { entries, todayIso, isPending, error, refetch } = useNextMealPlanDay()

  if (isPending) return <TonightSkeleton />
  if (error) return <SectionError onRetry={() => void refetch()} />

  const pick = pickTonight(entries)

  return pick ? (
    <TonightCard pick={pick} todayIso={todayIso} weekStartDay={weekStartDay} />
  ) : (
    <TonightEmpty />
  )
}

export default TonightSection
