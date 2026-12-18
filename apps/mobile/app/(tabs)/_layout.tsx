import { useEffect, useMemo } from 'react'
import { NativeTabs } from 'expo-router/unstable-native-tabs'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useSeedLanguagePreference } from '@carrot/shared/hooks/useSeedLanguagePreference'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import { useHousehold } from '../../src/context/HouseholdContext'
import { useResolvedColorScheme } from '../../src/context/ColorSchemeContext'
import { persistLanguage } from '../../src/i18n'

export default function TabsLayout() {
  const { t, i18n } = useTranslation()
  const { preferences } = usePreferences()
  const { hasNoHouseholds, isHouseholdsUnavailable, invitations } = useHousehold()
  const colorScheme = useResolvedColorScheme()
  const invitationCount = invitations.length
  const gated = hasNoHouseholds || isHouseholdsUnavailable
  const nativeTabProps = useMemo(() => ({ colorScheme }), [colorScheme])

  useSeedLanguagePreference(i18n.language)
  useEffect(() => {
    const lang = resolveSupportedLocale(preferences?.language)
    if (lang && lang !== i18n.language) {
      void i18n.changeLanguage(lang)
      void persistLanguage(lang)
    }
  }, [preferences?.language, i18n])

  return (
    <NativeTabs unstable_nativeProps={nativeTabProps}>
      {gated && (
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf={hasNoHouseholds ? 'sparkles' : 'house'} md={hasNoHouseholds ? 'auto_awesome' : 'home'} />
          <NativeTabs.Trigger.Label>{t(hasNoHouseholds ? 'nav.gettingStarted' : 'nav.home')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      )}

      {!gated && (
        <NativeTabs.Trigger name="home">
          <NativeTabs.Trigger.Icon sf="house" md="home" />
          <NativeTabs.Trigger.Label>{t('nav.home')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      )}

      {!gated && (
        <NativeTabs.Trigger name="browse">
          <NativeTabs.Trigger.Icon sf="book" md="menu_book" />
          <NativeTabs.Trigger.Label>{t('nav.browse')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      )}

      {!gated && (
        <NativeTabs.Trigger name="meal-plan" disableAutomaticContentInsets disableScrollToTop>
          <NativeTabs.Trigger.Icon sf="calendar" md="calendar_today" />
          <NativeTabs.Trigger.Label>{t('nav.mealPlan')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      )}

      {!gated && (
        <NativeTabs.Trigger name="shopping">
          <NativeTabs.Trigger.Icon sf="cart" md="shopping_cart" />
          <NativeTabs.Trigger.Label>{t('nav.shopping')}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      )}

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
        <NativeTabs.Trigger.Label>{t('nav.settings')}</NativeTabs.Trigger.Label>
        {invitationCount > 0 && <NativeTabs.Trigger.Badge>{String(invitationCount)}</NativeTabs.Trigger.Badge>}
      </NativeTabs.Trigger>
    </NativeTabs>
  )
}
