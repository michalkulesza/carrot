import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import { createRandomId } from '@carrot/shared/utils/randomId'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'

interface DuplicateInput {
  name: string
  /** Undefined when the user has no household list loaded: the active one is used. */
  household: HouseholdOut | undefined
  isActiveHousehold: boolean
}

/**
 * Runs the duplicate request for one open dialog. The idempotency key is created once per open
 * and reused when the user retries after an error; repeated submits while running are ignored.
 */
export const useDuplicateSubmit = (recipe: RecipeOut, onDone: () => void) => {
  const { t } = useTranslation()
  const { duplicate } = useRecipes(false)
  const key = useRef(createRandomId())
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const submit = useCallback(
    async ({ name, household, isActiveHousehold }: DuplicateInput) => {
      if (running.current) return
      running.current = true
      setBusy(true)
      setFailed(false)
      try {
        await duplicate.mutateAsync({
          id: recipe.id,
          title: name.trim(),
          idempotencyKey: key.current,
          householdId: isActiveHousehold ? undefined : household?.id,
        })
        toast.success(
          isActiveHousehold
            ? t('recipes.duplicated')
            : t('recipes.duplicatedTo', { household: household?.name }),
          { timeout: 3000 }
        )
        onDone()
      } catch {
        setFailed(true)
        running.current = false
        setBusy(false)
      }
    },
    [duplicate, recipe.id, onDone, t]
  )

  return { submit, busy, failed }
}
