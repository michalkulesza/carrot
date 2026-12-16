import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { FOCUS_RING, HOVER_TRANSITION } from './styles'

interface SeeAllLinkProps {
  to: string
  label?: string
}

const SeeAllLink = ({ to, label }: SeeAllLinkProps) => {
  const { t } = useTranslation()

  return (
    <Link
      to={to}
      className={`inline-flex min-h-6 shrink-0 items-center rounded-md px-1 text-meta font-semibold text-action-ink hover:underline hover:decoration-2 hover:underline-offset-2 ${HOVER_TRANSITION} ${FOCUS_RING}`}
    >
      {label ?? t('home.seeAll')}
    </Link>
  )
}

export default SeeAllLink
