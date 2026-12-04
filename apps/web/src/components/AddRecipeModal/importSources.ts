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
    title: 'var(--color-source-url-title)',
    hint: 'var(--color-source-url-hint)',
    ring: 'var(--color-action)',
    soft: 'var(--color-action-tint)',
  },
  image: {
    tile: 'var(--color-source-image-tile)',
    solid: 'var(--color-source-image-solid)',
    title: 'var(--color-source-image-title)',
    hint: 'var(--color-source-image-hint)',
    ring: 'var(--color-source-image-solid)',
    soft: 'var(--color-source-image-tile)',
  },
  text: {
    tile: 'var(--color-success-tint)',
    solid: 'var(--color-success-check)',
    title: 'var(--color-source-text-title)',
    hint: 'var(--color-success-ink)',
    ring: 'var(--color-success-check)',
    soft: 'var(--color-success-tint)',
  },
}

const platformColors = (token: string) => ({
  bg: `var(--color-platform-${token}-bg)`,
  fg: `var(--color-platform-${token}-fg)`,
})

export const PLATFORM_COLORS: Record<LinkPlatform, { bg: string; fg: string }> =
  {
    Instagram: platformColors('instagram'),
    TikTok: platformColors('tiktok'),
    YouTube: platformColors('youtube'),
    Website: platformColors('website'),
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
