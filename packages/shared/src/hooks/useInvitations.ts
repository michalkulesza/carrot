import { useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'

const MAX_BACKOFF_MULTIPLIER = 8

export const useInvitations = (refetchIntervalMs = 30_000, { enabled = true }: { enabled?: boolean } = {}) => {
  const api = useApiClient()
  const qc = useQueryClient()

  const lastDataRef = useRef<unknown>(undefined)
  const unchangedPollsRef = useRef(0)

  const query = useQuery({
    queryKey: ['invitations'],
    queryFn: api.listInvitations,
    // Back off (capped) while nothing changes, and stop polling after an error;
    // a refocus/remount/invalidate refetch resumes it.
    refetchInterval: (q) => {
      if (q.state.status === 'error') return false
      if (q.state.data !== lastDataRef.current) {
        lastDataRef.current = q.state.data
        unchangedPollsRef.current = 0
      } else {
        unchangedPollsRef.current += 1
      }
      return refetchIntervalMs * Math.min(2 ** unchangedPollsRef.current, MAX_BACKOFF_MULTIPLIER)
    },
    enabled,
  })

  const accept = useMutation({
    mutationFn: api.acceptInvitation,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invitations'] })
      qc.invalidateQueries({ queryKey: ['households'] })
    },
  })

  const decline = useMutation({
    mutationFn: api.declineInvitation,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitations'] }),
  })

  return {
    invitations: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    accept,
    decline,
  }
}
