import { proxyUrl } from '../../../../utils/imageUtils'
import NetworkImage from '../../../NetworkImage'

interface ThumbCellProps {
  url: string | null
}

// Decorative: the row's title button already names the recipe.
const ThumbCell = ({ url }: ThumbCellProps) => {
  const proxied = proxyUrl(url)

  if (!proxied) {
    return (
      <div
        className="h-12.5 w-12.5 rounded-thumb overflow-hidden bg-control shrink-0 flex items-center justify-center text-ink-tertiary text-subtitle"
        aria-hidden="true"
      >
        🍽
      </div>
    )
  }

  return (
    <NetworkImage
      src={proxied}
      size="thumb"
      alt=""
      className="h-12.5 w-12.5 rounded-thumb shrink-0"
    />
  )
}

export default ThumbCell
