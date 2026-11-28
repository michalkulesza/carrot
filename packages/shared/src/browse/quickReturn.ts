export interface QuickReturnInput {
  distance: number
  maxDistance: number
  staticHeight: number
  anchor: number
  visible: boolean
  deadZone: number
}

export interface QuickReturnResult {
  visible: boolean
  anchor: number
}

export const computeNextVisibility = ({
  distance: rawDistance,
  maxDistance,
  staticHeight,
  anchor,
  visible,
  deadZone,
}: QuickReturnInput): QuickReturnResult => {
  'worklet'
  const distance = Math.min(Math.max(rawDistance, 0), Math.max(maxDistance, 0))

  if (maxDistance <= 0 || distance <= staticHeight) return { visible: false, anchor: distance }
  if (anchor < 0) return { visible, anchor: distance }
  if (distance > anchor + deadZone) return { visible: false, anchor: distance }
  if (distance < anchor - deadZone) return { visible: true, anchor: distance }

  return { visible, anchor }
}
