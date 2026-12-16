import { useTranslation } from 'react-i18next'
import { FOCUS_RING } from '../../../utils/focusRing'

interface PasswordToggleProps {
  shown: boolean
  onToggle: () => void
  disabled?: boolean
}

/**
 * "Show" / "Hide" text button for a password field. The visible word changes with the state and
 * the accessible name spells it out ("Show password" / "Hide password"), so the state is read
 * without relying on the visual alone.
 */
const PasswordToggle = ({
  shown,
  onToggle,
  disabled = false,
}: PasswordToggleProps) => {
  const { t } = useTranslation()

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-label={
        shown
          ? t('a11y.account.hidePasswordLabel')
          : t('a11y.account.showPasswordLabel')
      }
      className={`flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-md px-1.5 text-[13px] font-extrabold text-action-ink transition-colors hover:underline motion-reduce:transition-none disabled:cursor-default disabled:no-underline ${FOCUS_RING}`}
    >
      {shown ? t('auth.hidePassword') : t('auth.showPassword')}
    </button>
  )
}

export default PasswordToggle
