import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { usePresentableSheet } from '../ui/usePresentableSheet'
import ConvertedAmountSheet from './ConvertedAmountSheet'
import type { ConvertedAmountInfo } from './helpers'

interface ConvertedAmountActions {
  open: (info: ConvertedAmountInfo) => void
}

const ConvertedAmountContext = createContext<ConvertedAmountActions>({ open: () => {} })

export const useConvertedAmountActions = () => useContext(ConvertedAmountContext)

interface ConvertedAmountProviderProps {
  children: ReactNode
}

export const ConvertedAmountProvider = ({ children }: ConvertedAmountProviderProps) => {
  const [info, setInfo] = useState<ConvertedAmountInfo | null>(null)
  const sheet = usePresentableSheet()
  const { present } = sheet

  const open = useCallback(
    (next: ConvertedAmountInfo) => {
      setInfo(next)
      present()
    },
    [present],
  )

  const actions = useMemo(() => ({ open }), [open])

  return (
    <ConvertedAmountContext.Provider value={actions}>
      {children}
      <ConvertedAmountSheet sheet={sheet} info={info} />
    </ConvertedAmountContext.Provider>
  )
}
