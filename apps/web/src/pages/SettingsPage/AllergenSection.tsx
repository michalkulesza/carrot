import { useMemo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Disclosure } from '@heroui/react'
import {
  ALLERGEN_KEYS,
  INTOLERANCE_KEYS,
} from '@carrot/shared/utils/allergenKeys'
import SkeletonText from '../../components/Skeleton/SkeletonText'
import CheckboxGroup from './CheckboxGroup'
import ControlSkeleton from './ControlSkeleton'
import CountPill from './CountPill'
import { useAllergenAutosave } from './useAllergenAutosave'

interface AllergenSectionProps {
  allergens: string[]
  /** Names the list (own or household's); null when there is only one list. */
  title: string | null
  /** Explains what the list applies to. */
  notice: ReactNode
  /** The saved list is still unknown: keep the checkboxes unusable so a default is never saved over it. */
  isLoading: boolean
  onSave: (data: string[]) => Promise<void>
  /** Toast text after a save, naming where it went. */
  successMessage?: string
}

const AllergenSection = ({
  allergens,
  title,
  notice,
  isLoading,
  onSave,
  successMessage,
}: AllergenSectionProps) => {
  const { t } = useTranslation()
  const { predefined, toggle: togglePredefined } = useAllergenAutosave(
    allergens,
    onSave,
    successMessage
  )

  const allergenCount = useMemo(
    () => ALLERGEN_KEYS.filter((key) => predefined.includes(key)).length,
    [predefined]
  )
  const intoleranceCount = useMemo(
    () => INTOLERANCE_KEYS.filter((key) => predefined.includes(key)).length,
    [predefined]
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {title && <h3 className="text-sm font-extrabold">{title}</h3>}
        {isLoading ? (
          <SkeletonText className="text-xs" width="w-32" />
        ) : (
          <p className="text-xs text-ink-tertiary">{notice}</p>
        )}
      </div>

      <div className="flex flex-col divide-y divide-line">
        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="w-full flex items-center justify-between py-2 text-sm font-medium text-ink-body">
              <span className="flex items-center gap-2">
                {title && <span className="sr-only">{title}:</span>}
                {t('settings.allergens')}
                {isLoading ? (
                  <ControlSkeleton kind="pill" className="h-5 w-6" />
                ) : (
                  <CountPill count={allergenCount} />
                )}
              </span>
              <Disclosure.Indicator />
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="pb-3">
              <CheckboxGroup
                keys={ALLERGEN_KEYS}
                namespace="allergens"
                disabled={isLoading}
                predefined={predefined}
                onToggle={togglePredefined}
              />
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>

        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="w-full flex items-center justify-between py-2 text-sm font-medium text-ink-body">
              <span className="flex items-center gap-2">
                {title && <span className="sr-only">{title}:</span>}
                {t('settings.intolerances')}
                {isLoading ? (
                  <ControlSkeleton kind="pill" className="h-5 w-6" />
                ) : (
                  <CountPill count={intoleranceCount} />
                )}
              </span>
              <Disclosure.Indicator />
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="pb-3">
              <CheckboxGroup
                keys={INTOLERANCE_KEYS}
                namespace="intolerances"
                disabled={isLoading}
                predefined={predefined}
                onToggle={togglePredefined}
              />
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>
      </div>
    </div>
  )
}

export default AllergenSection
