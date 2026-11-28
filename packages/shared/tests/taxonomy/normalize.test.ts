import { describe, expect, it } from 'vitest'
import { EMPTY_TAXONOMY, normalizeTaxonomy, timeBucketsFor, toggleTaxonomySlug } from '../../src/taxonomy'

describe('normalizeTaxonomy', () => {
  it('applies vegan and keto implications', () => {
    const result = normalizeTaxonomy({ diet: ['keto', 'vegan'] })
    expect(result.diet).toEqual(['vegetarian', 'vegan', 'dairy-free', 'low-carb', 'keto'])
  })

  it('adds meal breakfast for dish type breakfast', () => {
    expect(normalizeTaxonomy({ dish_type: 'breakfast' }).meal).toEqual(['breakfast'])
  })

  it('drops none when other slugs are present', () => {
    expect(normalizeTaxonomy({ protein: ['none', 'fish'], carb: ['none'] })).toMatchObject({
      protein: ['fish'],
      carb: ['none'],
    })
  })

  it('dedupes, orders canonically and drops unknown slugs', () => {
    const result = normalizeTaxonomy({ cuisine: ['french', 'italian', 'french', 'atlantis'], dish_type: 'nope' })
    expect(result.cuisine).toEqual(['italian', 'french'])
    expect(result.dish_type).toBeNull()
  })

  it('handles null input', () => {
    expect(normalizeTaxonomy(null)).toEqual(EMPTY_TAXONOMY)
  })
})

describe('toggleTaxonomySlug', () => {
  it('selecting none clears the other slugs and selecting another removes none', () => {
    const withFish = normalizeTaxonomy({ protein: ['chicken', 'fish'] })
    const none = toggleTaxonomySlug(withFish, 'protein', 'none')
    expect(none.protein).toEqual(['none'])
    expect(toggleTaxonomySlug(none, 'protein', 'beef').protein).toEqual(['beef'])
  })

  it('dish type is single select and toggles off', () => {
    const soup = toggleTaxonomySlug(EMPTY_TAXONOMY, 'dishType', 'soup')
    expect(soup.dish_type).toBe('soup')
    expect(toggleTaxonomySlug(soup, 'dishType', 'salad').dish_type).toBe('salad')
    expect(toggleTaxonomySlug(soup, 'dishType', 'soup').dish_type).toBeNull()
  })

  it('selecting vegan lights up implied diets', () => {
    expect(toggleTaxonomySlug(EMPTY_TAXONOMY, 'diet', 'vegan').diet).toEqual(['vegetarian', 'vegan', 'dairy-free'])
  })
})

describe('timeBucketsFor', () => {
  it('is cumulative', () => {
    expect(timeBucketsFor(10)).toEqual(['lte15', 'lte30', 'lte60'])
    expect(timeBucketsFor(30)).toEqual(['lte30', 'lte60'])
    expect(timeBucketsFor(60)).toEqual(['lte60'])
    expect(timeBucketsFor(61)).toEqual(['gt60'])
  })

  it('matches no bucket for null', () => {
    expect(timeBucketsFor(null)).toEqual([])
  })
})
