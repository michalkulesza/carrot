import { useTranslation } from 'react-i18next'

/**
 * The "opens in a new tab" notice for a link whose text is also a heading or dialog name. It is
 * hidden from view and from the heading's own text; the link points at it with
 * `aria-describedby={id}`, so the notice is read as the link's description, not part of its name.
 */
const NewTabNotice = ({ id }: { id: string }) => {
  const { t } = useTranslation()

  return (
    <span id={id} hidden>
      {t('a11y.opensInNewTab')}
    </span>
  )
}

export default NewTabNotice
