import { useTranslation } from 'react-i18next'
import Skeleton from '../../../Skeleton'

const NotesFieldSkeleton = ({ desktop }: { desktop: boolean }) => {
  const { t } = useTranslation()

  return (
    <div className={`flex flex-col gap-2 ${desktop ? '' : 'pt-1.5'}`}>
      <p className="text-xs font-bold uppercase tracking-[0.07em] text-ink-tertiary">
        {t('recipes.notes')}
      </p>
      <Skeleton className={`w-full rounded-xl ${desktop ? 'h-19' : 'h-21'}`} />
    </div>
  )
}

export default NotesFieldSkeleton
