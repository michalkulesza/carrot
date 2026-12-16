import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import SparkleIcon from '../RecipesPage/RecipeSearch/SparkleIcon'

const SHORTCUT_KEY = '/'

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** Focuses the field on "/" unless the user is typing somewhere or holding a modifier. */
const useSlashFocus = (input: RefObject<HTMLInputElement | null>) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SHORTCUT_KEY || event.defaultPrevented) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditable(event.target)) return

      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [input])
}

/** A real input that hands the query to the Recipes search (which opens its results panel). */
const SearchLauncher = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  useSlashFocus(inputRef)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const query = text.trim()
    if (!query) return

    navigate(`/recipes?q=${encodeURIComponent(query)}`, {
      state: { focusSearch: true },
    })
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="group relative flex h-12.5 items-center gap-3 rounded-panel bg-search-field px-4 shadow-search-field transition-shadow duration-200 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action hover:shadow-[inset_0_0_0_1px_var(--color-input-border),var(--elevation-grid-card)] motion-reduce:transition-none"
    >
      <SparkleIcon className="size-5 shrink-0 text-action-ink" />
      <input
        ref={inputRef}
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={t('webHome.search.label')}
        aria-keyshortcuts={SHORTCUT_KEY}
        placeholder={t('webHome.search.placeholder')}
        autoComplete="off"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-placeholder"
      />
      <kbd
        aria-hidden="true"
        className="shrink-0 rounded-md bg-control px-2 py-0.5 font-sans text-xs font-bold text-ink-secondary"
      >
        {SHORTCUT_KEY}
      </kbd>
    </form>
  )
}

export default SearchLauncher
