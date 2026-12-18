import { useMemo } from 'react'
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
  scopeLabel: string
  /** The saved list is still unknown: keep the checkboxes unusable so a default is never saved over it. */
  isLoading: boolean
  onSave: (data: string[]) => Promise<void>
}

const AllergenSection = ({
  allergens,
  scopeLabel,
  isLoading,
  onSave,
}: AllergenSectionProps) => {
  const { t } = useTranslation()
  const { predefined, toggle: togglePredefined } = useAllergenAutosave(
    allergens,
    onSave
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
      {isLoading ? (
        <SkeletonText className="text-xs" width="w-32" />
      ) : (
        <p className="text-xs text-ink-tertiary">{scopeLabel}</p>
      )}

      <div className="flex flex-col divide-y divide-line">
        <Disclosure>
          <Disclosure.Heading>
            <Disclosure.Trigger className="w-full flex items-center justify-between py-2 text-sm font-medium text-ink-body">
              <span className="flex items-center gap-2">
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
