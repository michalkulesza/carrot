import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
import { useAnnounce } from '../../hooks/useAnnounce'
import { HelpIcon } from './PopupIcons'

interface AllergenStatusNoticeProps {
  recipeId: string
  checking: boolean
}

const AllergenStatusNotice = ({
  recipeId,
  checking,
}: AllergenStatusNoticeProps) => {
  const { t } = useTranslation()
  const announce = useAnnounce()
  const message = checking
    ? t('recipes.allergensChecking')
    : t('recipes.allergensUncertain')

  useEffect(() => {
    if (checking) trackAllergenCheckingSeen(recipeId, 'recipe')
  }, [checking, recipeId])
  // The notice appears (and changes from checking to done) without moving focus.
  useEffect(() => {
    announce(message)
  }, [message, announce])

  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-note px-3.5 py-3 text-[13px] font-semibold leading-snug text-allergen-ink">
      <HelpIcon size={18} className="shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export default AllergenStatusNotice
