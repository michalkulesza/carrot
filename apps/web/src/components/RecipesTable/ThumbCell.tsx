import { proxyUrl } from '../../utils/imageUtils'
import NetworkImage from '../NetworkImage'

interface ThumbCellProps {
  url: string | null
  title: string
}

const ThumbCell = ({ url, title }: ThumbCellProps) => {
  const proxied = proxyUrl(url)

  if (!proxied) {
    return (
      <div className="h-12 w-12 rounded-xl overflow-hidden bg-control shrink-0 flex items-center justify-center text-ink-placeholder text-xl">
        🍽
      </div>
    )
  }

  return (
    <NetworkImage
      src={proxied}
      alt={title}
      className="h-12 w-12 rounded-xl shrink-0"
    />
  )
}

export default ThumbCell
