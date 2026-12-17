import { useEffect, useRef } from 'react'
import { clearDraftBackup, saveDraftBackup } from '../../utils/draftBackup'
import { wasSessionExpired } from '../../utils/sessionExpired'
import type { EditState } from './helpers'

const SAVE_DELAY_MS = 400

/**
 * Mirrors unsaved edits to sessionStorage so a 401 mid-edit doesn't lose them. The backup is
 * dropped whenever editing ends (save, cancel, close) except when the session has expired.
 */
export const useDraftBackup = ({
  userId,
  recipeId,
  editVersion,
  draft,
  active,
}: {
  userId: string | undefined
  recipeId: string | undefined
  editVersion: number | undefined
  draft: EditState | null
  active: boolean
}) => {
  const latest = useRef({ userId, recipeId, editVersion, draft })
  useEffect(() => {
    latest.current = { userId, recipeId, editVersion, draft }
  })

  useEffect(() => {
    if (!active || !userId || !recipeId || !draft) return
    const write = () =>
      saveDraftBackup(userId, recipeId, {
        editVersion: editVersion ?? null,
        draft,
      })
    const timer = setTimeout(write, SAVE_DELAY_MS)

    return () => {
      clearTimeout(timer)
      // The 401 handler unmounts everything at once: flush the pending write before it is lost.
      if (wasSessionExpired()) write()
    }
  }, [active, userId, recipeId, editVersion, draft])

  // Editing ended (or the modal closed): the backup is only for an expired session.
  useEffect(() => {
    if (!active) return

    return () => {
      const { userId: u, recipeId: r } = latest.current
      if (u && r && !wasSessionExpired()) clearDraftBackup(u, r)
    }
  }, [active, recipeId])
}
