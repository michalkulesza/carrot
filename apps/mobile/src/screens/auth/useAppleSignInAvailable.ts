import { useQuery } from '@tanstack/react-query'
import { isAppleSignInAvailable } from '../../utils/appleAuth'

export const useAppleSignInAvailable = (): boolean => {
  const { data } = useQuery({
    queryKey: ['apple-sign-in-available'],
    queryFn: isAppleSignInAvailable,
    // The query cache is persisted to disk, so a stale "unavailable" from an older binary must not stick.
    staleTime: 0,
  })

  return data === true
}
