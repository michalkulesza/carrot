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
        className="h-[50px] w-[50px] rounded-[13px] overflow-hidden bg-control shrink-0 flex items-center justify-center text-ink-placeholder text-xl"
        aria-hidden="true"
      >
        🍽
      </div>
    )
  }

  return (
    <NetworkImage
      src={proxied}
      alt=""
      className="h-[50px] w-[50px] rounded-[13px] shrink-0"
    />
  )
}

export default ThumbCell
