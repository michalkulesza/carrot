import { safeGet, safeRemove, safeSet } from './safeStorage'

const KEY = 'carrot.sessionExpired'

// Set when a 401 (not an explicit logout) ends the session; the login page explains why.
export const markSessionExpired = () => safeSet(KEY, '1', 'session')
export const clearSessionExpired = () => safeRemove(KEY, 'session')
export const wasSessionExpired = () => safeGet(KEY, 'session') === '1'
