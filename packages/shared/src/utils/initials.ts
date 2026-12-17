export const getInitials = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean)

  const [first = '', second] = words
  if (second !== undefined) {
    return ((first[0] ?? '') + (second[0] ?? '')).toUpperCase()
  }

  return first.slice(0, 2).toUpperCase()
}
