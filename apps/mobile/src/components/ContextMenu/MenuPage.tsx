import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { MENU_BLOCK_GAP } from './constants'
import MenuBlock from './MenuBlock'
import { MenuBackRow, MenuBanner, MenuHeader, MenuTip } from './MenuChrome'
import type { ContextMenuBanner, ContextMenuItem } from './types'

interface MenuPageProps {
  items: ContextMenuItem[]
  onItemPress: (item: ContextMenuItem) => void
  onBannerPress: (action: () => void) => void
  title?: string
  message?: string
  tip?: string
  banner?: ContextMenuBanner
  /** Set on submenu pages: shows the back row and tightens row padding. */
  backTitle?: string
  onBack?: () => void
}

const MenuPage = ({ items, onItemPress, onBannerPress, title, message, tip, banner, backTitle, onBack }: MenuPageProps) => {
  const blocks = useMemo(
    () => [items.filter((item) => !item.destructive), items.filter((item) => item.destructive)].filter((b) => b.length),
    [items],
  )
  const isChild = backTitle !== undefined

  const top = (
    <>
      {isChild && onBack ? <MenuBackRow title={backTitle} onPress={onBack} /> : null}
      {title || message ? <MenuHeader title={title} message={message} /> : null}
      {banner ? <MenuBanner banner={banner} onPress={onBannerPress} /> : null}
    </>
  )

  return (
    <View style={styles.page}>
      {blocks.map((block, index) => (
        <MenuBlock
          key={block[0].key}
          items={block}
          compact={isChild}
          onPress={onItemPress}
          top={index === 0 ? top : undefined}
          bottom={index === 0 && tip ? <MenuTip text={tip} /> : undefined}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { gap: MENU_BLOCK_GAP },
})

export default memo(MenuPage)
