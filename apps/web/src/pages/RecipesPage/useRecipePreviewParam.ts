import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { readPreviewId, withPreviewId } from './RecipePreview/helpers'

/** The open Recipe preview, kept in `?preview=<id>` so it survives reload and back/forward. */
export const useRecipePreviewParam = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const previewId = useMemo(
    () => readPreviewId(location.search),
    [location.search]
  )

  const go = useCallback(
    (id: string | null, replace: boolean) => {
      navigate(
        {
          pathname: location.pathname,
          search: withPreviewId(location.search, id),
          hash: location.hash,
        },
        { replace, state: location.state }
      )
    },
    [
      location.hash,
      location.pathname,
      location.search,
      location.state,
      navigate,
    ]
  )

  // The first open pushes (back closes it); switching recipes replaces.
  const openPreview = useCallback(
    (id: string) => {
      if (id === previewId) return
      go(id, previewId !== null)
    },
    [go, previewId]
  )

  const closePreview = useCallback(() => {
    if (previewId === null) return
    go(null, true)
  }, [go, previewId])

  return { previewId, openPreview, closePreview }
}
