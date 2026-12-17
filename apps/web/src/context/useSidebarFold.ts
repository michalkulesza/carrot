import { createContext, useContext } from 'react'

interface SidebarFoldContextValue {
  folded: boolean
  setFolded: (folded: boolean) => void
}

export const SidebarFoldContext = createContext<SidebarFoldContextValue | null>(
  null
)

export const useSidebarFold = () => {
  const context = useContext(SidebarFoldContext)
  if (!context) {
    throw new Error('useSidebarFold must be used within SidebarFoldProvider')
  }

  return context
}
