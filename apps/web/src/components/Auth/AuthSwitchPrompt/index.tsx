import { Link } from 'react-router-dom'

interface AuthSwitchPromptProps {
  prompt: string
  linkLabel: string
  to: string
}

const AuthSwitchPrompt = ({ prompt, linkLabel, to }: AuthSwitchPromptProps) => (
  <p className="text-center text-sm font-semibold text-ink-secondary">
    {prompt}{' '}
    <Link to={to} className="font-extrabold text-action-ink">
      {linkLabel}
    </Link>
  </p>
)

export default AuthSwitchPrompt
