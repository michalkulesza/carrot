import { Link } from 'react-router-dom'
import { FOCUS_RING } from '../../../utils/focusRing'

interface AuthSwitchPromptProps {
  prompt: string
  linkLabel: string
  to: string
}

const AuthSwitchPrompt = ({ prompt, linkLabel, to }: AuthSwitchPromptProps) => (
  <p className="text-center text-sm font-semibold text-ink-secondary">
    {prompt}{' '}
    <Link
      to={to}
      className={`rounded-md font-extrabold text-action-ink hover:underline ${FOCUS_RING}`}
    >
      {linkLabel}
    </Link>
  </p>
)

export default AuthSwitchPrompt
