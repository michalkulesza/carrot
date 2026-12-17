import { describe, expect, it } from 'vitest'
import { getCollator } from '../../src/utils/collator'
import { decimalSeparatorFor, formatQuantity } from '../../src/utils/ingredientScaling'
import { aggregateIngredients } from '../../src/utils/ingredientUtils'
import { foldForSearch } from '../../src/utils/searchFold'
import { sortRecipes, type SortableRecipe } from '../../src/taxonomy/sort'
import { formatStatedEquivalentLine } from '../../src/utils/statedEquivalents'
import { formatConversionAmount } from '../../src/utils/unitConversions'
import { formatDurationLabel, parseDurationMatches, parseDurationSeconds } from '../../src/utils/timerUtils'

describe('foldForSearch', () => {
  it('strips diacritics and maps non-decomposing letters', () => {
    expect(foldForSearch('Żurek')).toBe('zurek')
    expect(foldForSearch('Straße Œuf Æble Smørrebrød')).toBe('strasse oeuf aeble smorrebrod')
    expect(foldForSearch('Jalapeño Äpfel')).toBe('jalapeno apfel')
  })
})

describe('getCollator', () => {
  it('caches per language and ignores accents/case', () => {
    expect(getCollator('pl')).toBe(getCollator('pl'))
    expect(getCollator('pl')).not.toBe(getCollator('de'))
    expect(getCollator('en').compare('a', 'A')).toBe(0)
    expect(getCollator('en').compare('item 2', 'item 10')).toBeLessThan(0)
  })
  it('sorts by language rules', () => {
    expect(['z', 'ä'].sort(getCollator('sv').compare)).toEqual(['z', 'ä'])
    expect(['z', 'ä'].sort(getCollator('de').compare)).toEqual(['ä', 'z'])
  })
  it('falls back for invalid locale tags', () => {
    expect(() => getCollator('not a locale!!')).not.toThrow()
  })
})

describe('sortRecipes by name with language', () => {
  const recipe = (id: string, title: string): SortableRecipe => ({
    id,
    title,
    created_at: '2024-01-01T00:00:00Z',
    total_time_minutes: null,
    kcal_per_serving: null,
  })
  it('uses the given language collation', () => {
    const list = [recipe('1', 'Zupa'), recipe('2', 'Ćwikła'), recipe('3', 'Chleb')]
    expect(sortRecipes(list, 'name', 'asc', {}, 'pl').map((r) => r.id)).toEqual(['3', '2', '1'])
  })
})

describe('aggregateIngredients language', () => {
  it('sorts with the language collator', () => {
    const entries = [{ recipe: { components: [{ ingredients: ['1 cup zeta', '1 cup ábaco'] }] } }] as never
    expect(aggregateIngredients(entries, 'es').map((i) => i.key)).toEqual(['ábaco', 'zeta'])
  })
})

describe('timer detection', () => {
  it('detects es/pt/fr/it units', () => {
    expect(parseDurationSeconds('Cocer 10 minutos')).toBe(600)
    expect(parseDurationSeconds('Cuocere 15 minuti')).toBe(900)
    expect(parseDurationSeconds('Attendere 30 secondi')).toBe(30)
    expect(parseDurationSeconds('Esperar 20 segundos')).toBe(20)
    expect(parseDurationSeconds('Laisser 45 secondes')).toBe(45)
    expect(parseDurationSeconds('Cuire 2 heures')).toBe(7200)
    expect(parseDurationSeconds('Hornear 2 horas')).toBe(7200)
    expect(parseDurationSeconds('Cuocere 2 ore')).toBe(7200)
  })
  it('parses decimals with . and ,', () => {
    expect(parseDurationSeconds('1,5 Stunden')).toBe(5400)
    expect(parseDurationSeconds('0.5 hours')).toBe(1800)
    expect(parseDurationSeconds('bake 2.5 minutes')).toBe(150)
  })
  it('does not match digits mid-number', () => {
    expect(parseDurationSeconds('version 1.2.5 min')).toBeNull()
    expect(parseDurationMatches('Cook 1.5 hours')).toHaveLength(1)
  })
  it('still handles combined and plain forms', () => {
    expect(parseDurationSeconds('1 hour and 20 minutes')).toBe(4800)
    expect(parseDurationSeconds('1 hora e 20 minutos')).toBe(4800)
    expect(parseDurationSeconds('godzinę')).toBeNull()
    expect(parseDurationSeconds('piecz przez 1 godzinę')).toBe(3600)
  })
})

describe('formatDurationLabel', () => {
  it('keeps the legacy format without a locale', () => {
    expect(formatDurationLabel(4800)).toBe('1h 20m')
    expect(formatDurationLabel(3600)).toBe('1h')
    expect(formatDurationLabel(90)).toBe('1m 30s')
    expect(formatDurationLabel(45)).toBe('45s')
  })
  it('uses Intl units with a locale', () => {
    expect(formatDurationLabel(4800, 'en')).toBe('1h 20m')
    expect(formatDurationLabel(90, 'en')).toBe('1m 30s')
    expect(formatDurationLabel(45, 'en')).toBe('45s')
    expect(formatDurationLabel(4800, 'de')).toMatch(/^1\s?\S+ 20\s?\S+$/)
  })
  it('falls back for invalid locales', () => {
    expect(formatDurationLabel(4800, 'not a locale!!')).toBe('1h 20m')
  })
})

describe('locale-aware numbers', () => {
  it('derives the decimal separator', () => {
    expect(decimalSeparatorFor()).toBe('.')
    expect(decimalSeparatorFor('en')).toBe('.')
    expect(decimalSeparatorFor('pl')).toBe(',')
    expect(decimalSeparatorFor('de')).toBe(',')
    expect(decimalSeparatorFor('bad locale!!')).toBe('.')
    expect(formatQuantity(1.2, decimalSeparatorFor('fr'))).toBe('1,2')
  })
  it('formats conversion amounts per locale', () => {
    expect(formatConversionAmount(1.2, 'cup', 1)).toBe('1.2 cup')
    expect(formatConversionAmount(1.2, 'cup', 1, 'pl')).toBe('1,2 cup')
  })
  it('formats stated equivalent lines per locale', () => {
    const base = {
      label: 'x',
      ingredient: { qty: '1.2', unit: 'cup', name: 'flour' },
      equivalent: { amount: 100, unit: 'g', per_unit: 'cup' },
      translateUnit: (unit: string) => unit,
    }
    expect(formatStatedEquivalentLine(base as never)).toContain('1.2 cup')
    expect(formatStatedEquivalentLine({ ...base, locale: 'de' } as never)).toContain('1,2 cup')
  })
})
