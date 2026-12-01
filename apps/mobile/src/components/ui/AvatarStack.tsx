import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import Avatar from '../Avatar'

export interface AvatarStackItem {
  id: string
  name: string
  color?: string
}

interface AvatarStackProps {
  items: AvatarStackItem[]
  size?: number
}

const OVERLAP = 10

const AvatarStack = ({ items, size = 48 }: AvatarStackProps) => (
  <View style={styles.row}>
    {items.map((item, index) => (
      <View key={item.id} style={index > 0 ? { marginLeft: -OVERLAP } : undefined}>
        <Avatar name={item.name} color={item.color} size={size} ring />
      </View>
    ))}
  </View>
)

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
})

export default memo(AvatarStack)
