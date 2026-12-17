import { useCallback, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ModalBody, ModalContainer, ModalDialog, toast } from '@heroui/react'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { ApiError } from '@carrot/shared/api/errors'
import { addPublicRecipeToLibrary, fetchPublicRecipe } from '../api/client'
import PublicRecipeDetailContent from '../components/RecipeDetailModal/PublicRecipeDetailContent'
import Modal from '../components/AnimatedModal'
import MenuSelect from '../components/ContextMenu/MenuSelect'
import ModalTitle from '../components/ModalTitle'
import { usePageTitle } from '../hooks/usePageTitle'
import { FOCUS_RING } from '../utils/focusRing'

/** The share link was revoked or never existed. */
const GONE_STATUSES = new Set([404, 410])

interface PublicRecipePageProps {
  token?: string
  signedIn?: boolean
  households?: HouseholdOut[]
  activeHouseholdId?: string | null
  onAdded?: (recipe: RecipeOut) => Promise<void>
  onClose?: () => void
}

const PublicRecipePage = ({
  token: suppliedToken,
  signedIn = false,
  households = [],
  activeHouseholdId = null,
  onAdded,
  onClose,
}: PublicRecipePageProps) => {
  const params = useParams()
  const token = suppliedToken ?? params.token ?? ''
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const addingRef = useRef(false)
  const [householdId, setHouseholdId] = useState<string | null>(
    activeHouseholdId ?? households[0]?.id ?? null
  )
  const {
    data: recipe,
    isLoading,
    error,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['public-recipe', token],
    queryFn: () => fetchPublicRecipe(token),
    retry: false,
    enabled: Boolean(token),
  })
  usePageTitle(recipe?.title)
  const handleAdd = useCallback(async () => {
    if (addingRef.current || !householdId) return
    addingRef.current = true
    setAdding(true)
    try {
      const added = await addPublicRecipeToLibrary(token, householdId)
      await onAdded?.(added)
    } catch {
      toast.danger(t('publicShare.addError'), { timeout: 4000 })
    } finally {
      addingRef.current = false
      setAdding(false)
    }
  }, [householdId, onAdded, token, t])

  if (!token)
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center">
        <div>
          <h1 className="text-display font-bold text-action-ink">Carrot</h1>
          <p className="mt-3 text-ink-secondary">
            {t('publicShare.marketing')}
          </p>
        </div>
      </div>
    )
  if (isLoading)
    return (
      <div role="status" className="min-h-screen grid place-items-center">
        {t('common.loading')}
      </div>
    )
  if (isError && error instanceof ApiError && GONE_STATUSES.has(error.status))
    return (
      <div
        role="alert"
        className="min-h-screen grid place-items-center p-6 text-center"
      >
        {t('publicShare.noLongerShared')}
      </div>
    )
  if (isError || !recipe)
    return (
      <div
        role="alert"
        className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <p>{t('publicShare.loadError')}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className={`cursor-pointer rounded-lg bg-action px-4 py-2 text-sm font-medium text-action-foreground transition-colors hover:bg-action-hover motion-reduce:transition-none ${FOCUS_RING}`}
        >
          {t('common.tryAgain')}
        </button>
      </div>
    )
  const needsHouseholdChoice = signedIn && households.length > 0
  const primaryAction =
    signedIn && !needsHouseholdChoice
      ? {
          label: adding ? t('common.loading') : t('publicShare.addToLibrary'),
          onClick: () => void handleAdd(),
          disabled: adding,
        }
      : !signedIn
        ? {
            label: `${t('publicShare.login')} — ${t('publicShare.addToLibrary')}`,
            onClick: () =>
              window.open(
                `/login?next=${encodeURIComponent(`/r/${token}`)}`,
                '_blank',
                'noopener,noreferrer'
              ),
            disabled: false,
          }
        : undefined
  const householdOptions = households.map((household) => ({
    id: household.id,
    label: household.name,
  }))
  const householdAction = needsHouseholdChoice ? (
    <div className="my-4 flex gap-3">
      <MenuSelect
        label={t('recipes.duplicateDialog.household')}
        value={householdId ?? ''}
        options={householdOptions}
        placement="below-start"
        className="min-w-0 flex-1"
        onChange={setHouseholdId}
      />
      <button
        type="button"
        disabled={adding || !householdId}
        onClick={() => void handleAdd()}
        className={`shrink-0 cursor-pointer rounded-lg bg-action px-4 py-2 text-sm font-medium text-action-foreground disabled:cursor-default disabled:opacity-60 ${FOCUS_RING}`}
      >
        {adding ? t('common.loading') : t('publicShare.addToLibrary')}
      </button>
    </div>
  ) : undefined
  const publicHeader = !signedIn && (
    <header className="sticky top-0 z-sticky flex items-center justify-between border-b border-line bg-surface-raised px-5 py-4 md:px-8">
      <Link
        to="/marketing"
        target="_blank"
        rel="noreferrer"
        className={`flex items-center gap-2 rounded-lg ${FOCUS_RING}`}
      >
        <img src="/favicon.svg" alt="" className="h-7 w-7 rounded-lg" />
        <span className="text-subtitle font-bold tracking-tight">Carrot</span>
        <span className="sr-only"> ({t('a11y.opensInNewTab')})</span>
      </Link>
      <Link
        to="/register"
        target="_blank"
        rel="noreferrer"
        className={`rounded-lg bg-action px-3 py-2 text-sm font-medium text-action-foreground hover:brightness-95 ${FOCUS_RING}`}
      >
        {t('publicShare.register')}
        <span className="sr-only"> ({t('a11y.opensInNewTab')})</span>
      </Link>
    </header>
  )
  const content = (
    <article className="bg-surface-page">
      {publicHeader}
      <PublicRecipeDetailContent
        recipe={recipe}
        token={token}
        primaryAction={primaryAction}
        primaryActionContent={householdAction}
      />
    </article>
  )
  if (!signedIn)
    return (
      <div className="w-full md:my-2 md:rounded-xl md:shadow-sm">{content}</div>
    )

  return (
    <Modal
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose?.()
      }}
    >
      <ModalContainer
        size="lg"
        scroll="inside"
        className="!rounded-xl overflow-hidden"
      >
        <ModalDialog className="!max-w-178 !p-0 max-h-[calc(100dvh-2rem)] sm:max-h-250 rounded-xl">
          <ModalTitle className="sr-only">{recipe.title}</ModalTitle>
          <ModalBody className="!p-0">{content}</ModalBody>
        </ModalDialog>
      </ModalContainer>
    </Modal>
  )
}

export default PublicRecipePage
