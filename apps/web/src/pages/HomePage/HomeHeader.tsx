import { useTranslation } from 'react-i18next'
import { parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import { useAuth } from '../../context/AuthContext'
import { greetingName, greetingPeriod } from './helpers'

interface HomeHeaderProps {
  todayIso: string
}

const HomeHeader = ({ todayIso }: HomeHeaderProps) => {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const name = greetingName(user?.nickname)
  const period = greetingPeriod(new Date().getHours())
  const greeting = name
    ? t(`webHome.greeting.${period}Named`, { name })
    : t(`webHome.greeting.${period}`)
  const date = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseISODateLocal(todayIso))

  return (
    <header className="flex min-w-0 flex-col gap-1">
      <p className="text-meta text-ink-secondary">{date}</p>
      <h1
        className="truncate text-display font-extrabold leading-tight tracking-display text-ink"
        title={greeting}
      >
        {greeting}
      </h1>
    </header>
  )
}

export default HomeHeader
