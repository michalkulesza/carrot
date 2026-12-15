import { useTranslation } from 'react-i18next'
import { useHousehold } from '../../../context/HouseholdContext'
import MyRecipesSection from '../MyRecipesSection'
import SubPageLayout from './SubPageLayout'

const MyRecipesPage = () => {
  const { t } = useTranslation()
  const { households, activeHouseholdId } = useHousehold()

  return (
    <SubPageLayout title={t('settings.myRecipes')}>
      <MyRecipesSection
        households={households}
        activeHouseholdId={activeHouseholdId}
        showAll
      />
    </SubPageLayout>
  )
}

export default MyRecipesPage
