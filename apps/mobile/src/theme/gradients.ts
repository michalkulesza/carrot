export const imageScrim = ['rgba(20,14,10,0.1)', 'rgba(20,14,10,0.8)'] as const

export const tileScrim = { colors: ['rgba(20,14,10,0)', 'rgba(20,14,10,0.7)'] as const, locations: [0.35, 1] as const }

export const landingScrim = {
  colors: ['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.62)'] as const,
  locations: [0, 0.22, 0.48, 1] as const,
}

export const blurredScrim = {
  colors: ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.3)'] as const,
  locations: [0, 0.35, 0.7] as const,
}

export const photoTextShadow = {
  textShadowColor: 'rgba(0,0,0,0.35)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 8,
} as const
