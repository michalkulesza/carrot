import { useTranslation } from 'react-i18next'

const AddRecipeError = ({ message }: { message: string | null }) => {
  const { t } = useTranslation()
  if (!message) return null

  return (
    <div
      role="alert"
      className="rounded-lg bg-danger-tint p-3 text-sm text-danger"
    >
      <strong>{t('addRecipe.importFailed')}</strong>
      <p className="mt-1">{message}</p>
    </div>
  )
}

export default AddRecipeError
