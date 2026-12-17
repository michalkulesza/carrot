import { createUuid } from '@carrot/shared/utils/randomId'
import { useState } from 'react'

const makeKeys = (count: number) =>
  Array.from({ length: count }, () => createUuid())

/**
 * Stable React keys for an editable list whose rows can be removed from the
 * middle. Keys live beside the draft, so they are never compared or saved.
 */
export const useRowKeys = (count: number) => {
  const [keys, setKeys] = useState(() => makeKeys(count))

  // Rows added (or replaced wholesale) elsewhere: grow or trim to match.
  if (keys.length !== count) {
    setKeys(
      keys.length < count
        ? [...keys, ...makeKeys(count - keys.length)]
        : keys.slice(0, count)
    )
  }

  const removeKey = (index: number) =>
    setKeys((current) => current.filter((_, i) => i !== index))

  return { keys, removeKey }
}
