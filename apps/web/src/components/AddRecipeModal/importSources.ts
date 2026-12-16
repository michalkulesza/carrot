export type ImportMode = 'url' | 'text' | 'image'

export type LinkPlatform = 'Website' | 'Instagram' | 'TikTok' | 'YouTube'

export interface SourceStyle {
  tile: string
  title: string
}

export const SOURCE_STYLES: Record<ImportMode, SourceStyle> = {
  url: {
    tile: 'var(--color-action-tint)',
    title: 'var(--color-action-tint-ink)',
  },
  image: {
    tile: 'var(--color-source-image-tile)',
    title: 'var(--color-source-image-title)',
  },
  text: {
    tile: 'var(--color-success-tint)',
    title: 'var(--color-source-text-title)',
  },
}

const platformColors = (token: string) => ({
  bg: `var(--color-${token}-bg)`,
  fg: `var(--color-${token}-fg)`,
})

export const PLATFORM_COLORS: Record<LinkPlatform, { bg: string; fg: string }> =
  {
    Instagram: platformColors('platform-instagram'),
    TikTok: platformColors('platform-tiktok'),
    YouTube: platformColors('platform-youtube'),
    // Websites share the Dairy aisle's blue.
    Website: platformColors('aisle-dairy'),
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
