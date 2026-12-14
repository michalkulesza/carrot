import { memo, useCallback, useRef } from 'react'
import { Pressable, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import { useTranslation } from 'react-i18next'
import Avatar from '../../components/Avatar'
import { menuIcons, ROW_MENU, useContextMenu } from '../../components/ContextMenu'
import { AppText } from '../../components/ui'
import { styles } from './styles'

export type RecipeMember = {
  id: string
  name: string
  label?: string
  color?: string
}

const AVATAR_SIZE = 20

interface MemberChipProps {
  member: RecipeMember
  onDeleteRecipe: () => void
}

const MemberChip = memo(({ member, onDeleteRecipe }: MemberChipProps) => {
  const { t } = useTranslation()
  const { openMenu } = useContextMenu()
  const anchorRef = useRef<View>(null)

  const handleLongPress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      openMenu({
        anchor: { x, y, width, height },
        ...ROW_MENU,
        title: member.name,
        items: [
          { key: 'delete', label: t('common.delete'), icon: menuIcons.trash, destructive: true, onPress: onDeleteRecipe },
        ],
      })
    })
  }, [member.name, onDeleteRecipe, openMenu, t])

  return (
    <View ref={anchorRef} collapsable={false}>
      <Pressable onLongPress={handleLongPress} accessibilityLabel={member.name}>
        <View style={styles.memberChip}>
          <Avatar name={member.name} label={member.label} color={member.color} size={AVATAR_SIZE} />
          <AppText variant="subtitle" tone="textSecondary" numberOfLines={1}>
            {member.name}
          </AppText>
        </View>
      </Pressable>
    </View>
  )
})

const RecipeMemberRow = ({ members, onDeleteRecipe }: { members: RecipeMember[]; onDeleteRecipe: () => void }) => (
  <>
    {members.map((member) => (
      <MemberChip key={member.id} member={member} onDeleteRecipe={onDeleteRecipe} />
    ))}
  </>
)

export default memo(RecipeMemberRow)
