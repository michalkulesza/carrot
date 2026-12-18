export interface SessionTokenStoreDeps {
  persist: (token: string) => Promise<void>
  erase: () => Promise<void>
  getToken: () => string | null
  setToken: (token: string | null) => void
}

// Every token write goes through one queue, so a renewal that finishes during logout (or after a
// different sign-in) can never bring an old session back or overwrite a newer one.
export const createSessionTokenStore = ({ persist, erase, getToken, setToken }: SessionTokenStoreDeps) => {
  let queue: Promise<unknown> = Promise.resolve()

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task)
    // A failed task must not break the tasks queued after it.
    queue = result.catch(() => undefined)

    return result
  }

  const save = (token: string): Promise<void> =>
    enqueue(async () => {
      await persist(token)
      setToken(token)
    })

  const clear = (): Promise<void> =>
    enqueue(async () => {
      setToken(null)
      await erase()
    })

  const replace = (current: string, next: string): Promise<boolean> =>
    enqueue(async () => {
      if (getToken() !== current) return false

      // A failed persist leaves the old in-memory token (still valid) in place.
      await persist(next)
      setToken(next)

      return true
    })

  return { save, clear, replace }
}

export type SessionTokenStore = ReturnType<typeof createSessionTokenStore>
