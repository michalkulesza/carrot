const COMBINING_MARKS = /[\u0300-\u036f]/g

/**
 * Lowercases and strips diacritics so "zurek" matches "Żurek" and "uber" matches "Über".
 * Letters that do not decompose under NFD (ł, ß, œ, æ, ø) are mapped explicitly.
 */
export const foldForSearch = (text: string): string =>
  text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/ß/g, 'ss')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
