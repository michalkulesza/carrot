import { useState, type InputHTMLAttributes } from 'react'
import PasswordToggle from '../../../components/Auth/PasswordToggle'
import ModalTextField from './ModalTextField'

interface ModalPasswordFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type'
> {
  id: string
  label: string
  hint?: string
  error?: string | null
}

/** A `ModalTextField` for a password, with a show/hide toggle inside the field. */
const ModalPasswordField = (props: ModalPasswordFieldProps) => {
  const [shown, setShown] = useState(false)

  return (
    <ModalTextField
      {...props}
      type={shown ? 'text' : 'password'}
      trailing={
        <PasswordToggle
          shown={shown}
          onToggle={() => setShown((current) => !current)}
          disabled={props.disabled}
        />
      }
    />
  )
}

export default ModalPasswordField
