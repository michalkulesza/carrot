import { toast } from '@heroui/react'
import { clampToastTimeout } from './clampToastTimeout'

interface QueueContent {
  actionProps?: unknown
}
interface QueueOptions {
  timeout?: number
  [key: string]: unknown
}
interface ToastQueueLike {
  add: (content: QueueContent, options?: QueueOptions) => string
}

let installed = false

/**
 * Raises every toast's timeout to the minimums in `clampToastTimeout`, whatever the call site asked for, so no
 * individual `toast.danger(..., { timeout: 3000 })` can undercut them. Call once at startup.
 * It wraps the single queue behind HeroUI's `toast`, which `ToastProvider` renders.
 */
export const enforceAccessibleToastTiming = () => {
  if (installed) return
  installed = true

  const queue = toast.getQueue() as unknown as ToastQueueLike
  const add = queue.add.bind(queue)
  queue.add = (content, options) =>
    add(content, {
      ...options,
      timeout: clampToastTimeout(
        options?.timeout,
        content.actionProps !== undefined
      ),
    })
}
