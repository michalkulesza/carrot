import type * as Notifications from 'expo-notifications'

export type NotificationData = Record<string, unknown>

const isNonEmptyObject = (value: unknown): value is NotificationData =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length > 0

// Older server builds send custom keys at the top level of the APNs payload, which expo-notifications
// does not copy into content.data on iOS; fall back to the raw push payload for those.
export const getNotificationData = (request: Notifications.NotificationRequest): NotificationData | undefined => {
  const { data } = request.content
  if (isNonEmptyObject(data)) return data

  const trigger = request.trigger
  if (!trigger || !('type' in trigger) || trigger.type !== 'push') return undefined
  if (!('payload' in trigger) || !isNonEmptyObject(trigger.payload)) return undefined

  const { aps: _aps, ...rest } = trigger.payload
  return rest
}
