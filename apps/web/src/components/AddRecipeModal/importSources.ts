export type ImportMode = 'url' | 'text' | 'image'

export type LinkPlatform = 'Website' | 'Instagram' | 'TikTok' | 'YouTube'

export interface SourceStyle {
  tile: string
  solid: string
  title: string
  hint: string
  ring: string
  soft: string
}

export const SOURCE_STYLES: Record<ImportMode, SourceStyle> = {
  url: {
    tile: 'var(--color-action-tint)',
    solid: 'var(--color-action)',
    title: '#7A3A12',
    hint: '#9A5A30',
    ring: 'var(--color-action)',
    soft: 'var(--color-action-tint)',
  },
  image: {
    tile: '#EEEAFE',
    solid: '#7C6AE0',
    title: '#3B2F8C',
    hint: '#5B4BC4',
    ring: '#7C6AE0',
    soft: '#EEEAFE',
  },
  text: {
    tile: 'var(--color-success-tint)',
    solid: 'var(--color-success-check)',
    title: '#1E5634',
    hint: 'var(--color-success-ink)',
    ring: 'var(--color-success-check)',
    soft: 'var(--color-success-tint)',
  },
}

export const PLATFORM_COLORS: Record<LinkPlatform, { bg: string; fg: string }> =
  {
    Instagram: { bg: '#FCE7F1', fg: '#B4236A' },
    TikTok: { bg: '#E9E8EE', fg: '#1F1D2B' },
    YouTube: { bg: '#FDE8E8', fg: '#C53030' },
    Website: { bg: '#E6EEFD', fg: '#2B5BC4' },
  }

export const detectPlatform = (value: string): LinkPlatform | null => {
  const text = value.trim().toLowerCase()
  if (!text) return null
  if (text.includes('instagram')) return 'Instagram'
  if (text.includes('tiktok')) return 'TikTok'
  if (text.includes('youtu')) return 'YouTube'
  if (/^https?:\/\/|^www\./.test(text)) return 'Website'

  return null
}

export interface ParsedRecipeText {
  title: string
  ingredients: number
  steps: number
  chars: number
}

// Recipe text can be in any supported language, independently of the UI locale.
const isStepLine = (line: string) =>
  /^(?:\d+[.)]\s|(?:step|schritt|krok|étape|etape|paso|passaggio|passo|etapa)\s*\d+(?!\d))/iu.test(
    line
  )

const INGREDIENT_AMOUNT_PATTERN =
  /^(?:\d+(?:[.,]\d+|\/\d+)?(?:\s+\d+\/\d+|\s*[½¼¾])?|[½¼¾])(?:\s|(?=[\p{L}]))/u
const INGREDIENT_CUE_PATTERN =
  /^(?:(?:(?:a|eine|una|une|un|uma)\s+)?(?:pinch|prise|szczypta|szczyptę|szczypty|pincée|pincee|pizca|pizzico|pitada))(?!\p{L})|^a\s|^[-•*]/iu

const isIngredientLine = (line: string) =>
  !isStepLine(line) &&
  (INGREDIENT_AMOUNT_PATTERN.test(line) || INGREDIENT_CUE_PATTERN.test(line))

export const parseRecipeText = (text: string): ParsedRecipeText => {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  return {
    title:
      lines.find((line) => !isStepLine(line) && !isIngredientLine(line)) ?? '',
    ingredients: lines.filter(isIngredientLine).length,
    steps: lines.filter(isStepLine).length,
    chars: text.length,
  }
}
