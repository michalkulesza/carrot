import { Fragment, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { useQuerySession } from '@carrot/shared/hooks/useQuerySession'
import { createQueryClient } from '../lib/queryClient'
import { useAuth } from './useAuth'

/** Gives each signed-in account its own query cache, so one account's data can never show under another. */
const AccountQueryProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth()
  const { id, client } = useQuerySession(user?.id ?? null, createQueryClient)

  return (
    <QueryClientProvider client={client}>
      <Fragment key={id}>{children}</Fragment>
    </QueryClientProvider>
  )
}

export default AccountQueryProvider
