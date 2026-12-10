// Cards flow into as many columns as fit (design: 4 across at the desktop content width), 18px apart.
export const GRID_CLASS =
  'grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-[18px] px-6 pb-6'

const CARD_BASE_CLASS =
  'group relative flex cursor-pointer select-none flex-col overflow-hidden rounded-[20px] bg-surface-raised shadow-[inset_0_0_0_1px_var(--color-line),0_10px_24px_-20px_rgba(40,30,20,0.5)] transition-[box-shadow,transform] duration-150 motion-reduce:transition-none hover:-translate-y-0.5 hover:shadow-[inset_0_0_0_1px_var(--color-line-strong),0_16px_30px_-18px_rgba(40,30,20,0.55)] motion-reduce:hover:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

const CARD_HIGHLIGHT_CLASS =
  'shadow-[inset_0_0_0_2px_var(--color-action),0_10px_24px_-20px_rgba(40,30,20,0.5)] hover:shadow-[inset_0_0_0_2px_var(--color-action),0_16px_30px_-18px_rgba(40,30,20,0.55)]'

/** Selected (multi-select) and active (preview open) cards share the action-coloured ring. */
export const getCardClass = (highlighted: boolean): string =>
  highlighted ? `${CARD_BASE_CLASS} ${CARD_HIGHLIGHT_CLASS}` : CARD_BASE_CLASS

const GLASS_BUTTON_CLASS =
  'flex h-[30px] w-[30px] cursor-pointer items-center justify-center rounded-full bg-[rgba(28,21,17,0.35)] text-white backdrop-blur-[8px] transition-[background-color,opacity] duration-150 motion-reduce:transition-none hover:bg-[rgba(28,21,17,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

export const FAVOURITE_BUTTON_CLASS = GLASS_BUTTON_CLASS

// Shown on hover / keyboard focus / while the menu is open; hidden otherwise.
export const MENU_WRAPPER_CLASS =
  'absolute bottom-2.5 right-2.5 opacity-0 transition-opacity duration-150 motion-reduce:transition-none focus-within:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 group-data-[menu-open=true]:opacity-100'

export const getCheckboxClass = (
  checked: boolean,
  isSelecting: boolean
): string => {
  const visibility = isSelecting
    ? 'opacity-100'
    : 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100'
  const tone = checked
    ? 'border-action bg-action text-action-foreground'
    : 'border-white bg-[rgba(28,21,17,0.35)] text-transparent backdrop-blur-[8px] hover:bg-[rgba(28,21,17,0.55)]'

  return `absolute left-2.5 top-2.5 flex h-[22px] w-[22px] cursor-pointer items-center justify-center rounded-[7px] border-2 transition-[opacity,background-color] duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${visibility} ${tone}`
}
