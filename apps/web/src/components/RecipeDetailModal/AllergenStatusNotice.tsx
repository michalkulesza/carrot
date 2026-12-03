import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { trackAllergenCheckingSeen } from '@carrot/shared/analytics'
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
  const message = checking
    ? t('recipes.allergensChecking')
    : t('recipes.allergensUncertain')

  useEffect(() => {
    if (checking) trackAllergenCheckingSeen(recipeId, 'recipe')
  }, [checking, recipeId])

  return (
    <div
      role="note"
      className="flex items-center gap-2.5 rounded-xl bg-note px-3.5 py-3 text-[13px] font-semibold leading-snug text-allergen-ink"
    >
      <HelpIcon size={18} className="shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export default AllergenStatusNotice
