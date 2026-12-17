import type { MealPlanEntry } from '@carrot/shared/types'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import i18n from '../../i18n'
import { DAYS_PER_WEEK, VISIBLE_WEEKS, addDays, weekDays } from './weekUtils'

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const buildRows = (
  entries: MealPlanEntry[],
  start: string
): (string | null)[][] => {
  const byDate = new Map<string, string[]>()
  for (const entry of entries) {
    const title = entry.recipe?.title ?? entry.text ?? ''
    byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), title])
  }

  return Array.from({ length: VISIBLE_WEEKS }, (_, week) =>
    weekDays(addDays(start, week * DAYS_PER_WEEK)).map((date) => {
      const titles = byDate.get(date)

      return titles ? titles.map(escapeHtml).join('<br>') : null
    })
  )
}

/** Prints the two visible weeks as a table; `start` is the first day of the first week. */
export const printMealPlan = (entries: MealPlanEntry[], start: string) => {
  const locale = i18n.language
  const headers = weekDays(start).map((date) =>
    new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(
      new Date(`${date}T12:00:00`)
    )
  )
  const headerCells = headers.map((d) => `<th>${escapeHtml(d)}</th>`).join('')
  const dataRows = buildRows(entries, start)
    .map((row, wi) => {
      const cells = row.map((cell) => `<td>${cell ?? ''}</td>`).join('')

      return `<tr class="${wi % 2 === 0 ? 'odd' : 'even'}">${cells}</tr>`
    })
    .join('')

  const html = `<!DOCTYPE html>
<html lang="${resolveSupportedLocale(i18n.language) ?? 'en'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(i18n.t('mealPlan.title'))} – ${start}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Roboto', sans-serif; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #356854;
    table-layout: fixed;
  }
  th {
    background: #356854;
    color: #fff;
    font-family: 'Times New Roman', serif;
    font-size: 12pt;
    text-align: center;
    vertical-align: middle;
    padding: 6px 4px;
    word-wrap: break-word;
  }
  td {
    font-family: 'Roboto', sans-serif;
    font-size: 10pt;
    color: #434343;
    text-align: center;
    vertical-align: middle;
    padding: 4px;
    height: 60mm;
    word-wrap: break-word;
  }
  tr.odd td  { background: #ffffff; }
  tr.even td { background: #f6f8f9; }
</style>
</head>
<body>
<table>
  <thead><tr>${headerCells}</tr></thead>
  <tbody>${dataRows}</tbody>
</table>
</body>
</html>`

  const win = window.open('', '_blank')
  if (win) {
    win.document.write(html)
    win.document.close()
    // Inline scripts in the written document are blocked by the CSP, so print from here.
    win.onafterprint = () => win.close()
    win.addEventListener('load', () => win.print())
  }
}
