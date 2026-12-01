export const parseIndexParam = (value: string | undefined) => {
  if (value === undefined || value === '') return null
  const parsed = Number(value)

  return Number.isInteger(parsed) ? parsed : null
}
