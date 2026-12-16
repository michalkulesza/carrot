import { useTranslation } from 'react-i18next'
import { Calendar } from 'react-feather'
import { useNavigate } from 'react-router-dom'
import { FOCUS_RING, HOVER_TRANSITION } from '../styles'

const TonightEmpty = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <section
      aria-label={t('webHome.tonight.title')}
      className="flex items-center gap-5 rounded-3xl bg-home-tonight p-4.5 text-home-tonight-ink shadow-home-tonight"
    >
      <span
        aria-hidden="true"
        className="flex size-22 shrink-0 items-center justify-center rounded-popup bg-home-tonight-control text-home-tonight-muted lg:size-30 lg:rounded-hero"
      >
        <Calendar size={32} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-action-ink">
            {t('tonight.kicker')}
          </p>
          <h2 className="text-2xl font-bold leading-tight">
            {t('webHome.tonight.empty')}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => navigate('/plan')}
          className={`inline-flex h-11.5 items-center rounded-control bg-action px-5 text-body font-bold text-action-foreground hover:bg-action-hover ${HOVER_TRANSITION} ${FOCUS_RING}`}
        >
          {t('home.planTonight')}
        </button>
      </div>
    </section>
  )
}

export default TonightEmpty
