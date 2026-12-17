import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import i18n from '../../i18n'
import type { Aisle } from './shoppingTypes'

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const renderAisle = ({ category, items }: Aisle): string => {
  const rows = items
    .map(
      (item) =>
        `<li class="${item.completed ? 'done' : ''}"><span class="box"></span>${escapeHtml(item.text)}</li>`
    )
    .join('')

  return `<section><h2>${escapeHtml(i18n.t(`shoppingList.categories.${category}`))}</h2><ul>${rows}</ul></section>`
}

/** Prints the list grouped by aisle, with a tick box in front of every item. */
export const printShoppingList = (allAisles: Aisle[]) => {
  const aisles = allAisles.filter((aisle) => aisle.items.length > 0)
  const title = escapeHtml(i18n.t('shoppingList.title'))
  const html = `<!DOCTYPE html>
<html lang="${resolveSupportedLocale(i18n.language) ?? 'en'}">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  @page { margin: 16mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Roboto', sans-serif; color: #1c1511; }
  h1 { font-size: 22pt; margin-bottom: 10mm; }
  .aisles { column-count: 2; column-gap: 12mm; }
  section { break-inside: avoid; margin-bottom: 8mm; }
  h2 { font-size: 13pt; border-bottom: 1px solid #d6cec5; padding-bottom: 2mm; margin-bottom: 2mm; }
  ul { list-style: none; }
  li { display: flex; align-items: center; gap: 3mm; font-size: 11pt; padding: 1.5mm 0; }
  li.done { color: #948b84; text-decoration: line-through; }
  .box { width: 4mm; height: 4mm; border: 1px solid #1c1511; border-radius: 1mm; flex-shrink: 0; }
</style>
</head>
<body>
<h1>${title}</h1>
<div class="aisles">${aisles.map(renderAisle).join('')}</div>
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
