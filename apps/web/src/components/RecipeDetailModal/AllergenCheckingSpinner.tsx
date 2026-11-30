import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

const AllergenCheckingSpinner = () => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const duration = reduceMotion ? 0 : 0.16

  return (
    <motion.span
      role="status"
      aria-label={t('recipes.ingredientChecking')}
      title={t('recipes.ingredientChecking')}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration }}
      className="flex shrink-0 items-center rounded-full bg-[#FEF3DC] px-2 py-0.5 text-[#A85A0B]"
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        aria-hidden="true"
        className="animate-spin motion-reduce:animate-none"
      >
        <path d="M12 3a9 9 0 1 0 9 9" />
      </svg>
    </motion.span>
  )
}

export default AllergenCheckingSpinner
