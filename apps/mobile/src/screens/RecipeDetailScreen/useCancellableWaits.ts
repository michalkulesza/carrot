import { useCallback, useEffect, useRef } from 'react'

// Promise-based frame/timer waits that are cancelled on unmount (pending promises simply never settle).
export const useCancellableWaits = () => {
  const framesRef = useRef(new Set<number>())
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const frames = framesRef.current
    const timers = timersRef.current

    return () => {
      frames.forEach((frame) => cancelAnimationFrame(frame))
      timers.forEach((timer) => clearTimeout(timer))
      frames.clear()
      timers.clear()
    }
  }, [])

  const waitFrame = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const frame = requestAnimationFrame(() => {
          framesRef.current.delete(frame)
          resolve()
        })
        framesRef.current.add(frame)
      }),
    [],
  )

  const wait = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve()
        }, ms)
        timersRef.current.add(timer)
      }),
    [],
  )

  return { waitFrame, wait }
}
