import { announce } from '../components/LiveAnnouncer/announcer'

/**
 * Returns the stable `announce(text)` function that speaks `text` politely through the shared
 * live region. Pass translated text. Use it for results that change without focus moving:
 * counts, adds and moves, step changes, copy results.
 *
 * Usage: `const announce = useAnnounce(); announce(t('mealPlan.added', { title }))`
 */
export const useAnnounce = () => announce
