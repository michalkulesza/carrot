export const formatCookingTime = (
  minutes: number | null,
  t: (key: string, options?: Record<string, unknown>) => string
) => {
  if (minutes === null) return ''
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours === 0) return t('recipes.durationMinutes', { minutes })
  if (remainingMinutes === 0) return t('recipes.durationHours', { hours })

  return t('recipes.durationHoursMinutes', {
    hours,
    minutes: remainingMinutes,
  })
}
