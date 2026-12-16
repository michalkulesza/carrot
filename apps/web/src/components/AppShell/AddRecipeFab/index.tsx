import { Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useHousehold } from '../../../context/HouseholdContext'

const AddRecipeFab = ({ onAddRecipe }: { onAddRecipe: () => void }) => {
  const { t } = useTranslation()
  const { households } = useHousehold()
  if (households.length === 0) return null

  return (
    <button
      onClick={onAddRecipe}
      className="hidden md:flex fixed bottom-8 right-8 w-14 h-14 rounded-full bg-action text-action-foreground shadow-xl items-center justify-center text-title hover:scale-105 active:scale-95 transition-transform z-nav cursor-pointer"
      aria-label={t('nav.addRecipe')}
    >
      <Plus size={20} strokeWidth={2.5} />
    </button>
  )
}

export default AddRecipeFab
