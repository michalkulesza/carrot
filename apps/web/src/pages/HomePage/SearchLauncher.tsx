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

const SHORTCUT_KEY = 'k'

/** Cmd on Apple devices, Ctrl everywhere else. */
const isApplePlatform = () =>
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)

const isShortcut = (event: KeyboardEvent, apple: boolean) =>
  event.key.toLowerCase() === SHORTCUT_KEY &&
  !event.altKey &&
  !event.shiftKey &&
  (apple ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey)

/**
 * Focuses the field on Ctrl+K (Cmd+K on Apple devices). A modifier keeps it clear of WCAG 2.1.4
 * (single-character shortcuts), and preventDefault stops the browser's own Ctrl+K (its search
 * bar). It does nothing while a modal has made this page inert.
 */
const useSearchShortcut = (
  input: RefObject<HTMLInputElement | null>,
  apple: boolean
) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isShortcut(event, apple)) return
      if (!input.current || input.current.closest('[inert]')) return

      event.preventDefault()
      input.current.focus()
      input.current.select()
    }
    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [input, apple])
}

/** A real input that hands the query to the Recipes search (which opens its results panel). */
const SearchLauncher = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [apple] = useState(isApplePlatform)
  useSearchShortcut(inputRef, apple)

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
      className="group relative flex h-12.5 items-center gap-3 rounded-panel bg-surface-raised px-4 shadow-search-field transition-shadow duration-200 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-action hover:shadow-[inset_0_0_0_1px_var(--color-input-border),var(--elevation-grid-card)] motion-reduce:transition-none"
    >
      <SparkleIcon className="size-5 shrink-0 text-action-ink" />
      <input
        ref={inputRef}
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label={t('webHome.search.label')}
        aria-keyshortcuts={apple ? 'Meta+K' : 'Control+K'}
        placeholder={t('webHome.search.placeholder')}
        autoComplete="off"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-input md:text-body text-ink outline-none placeholder:text-ink-tertiary"
      />
      <kbd
        aria-hidden="true"
        className="hidden shrink-0 rounded-md bg-control px-2 py-0.5 font-sans text-xs font-bold text-ink-secondary sm:pointer-fine:inline-block"
      >
        {apple ? '⌘K' : 'Ctrl K'}
      </kbd>
    </form>
  )
}

export default SearchLauncher
