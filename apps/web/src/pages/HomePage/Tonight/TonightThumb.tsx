import { Calendar } from 'react-feather'
import NetworkImage from '../../../components/NetworkImage'
import { proxyUrl } from '../../../utils/imageUtils'

interface TonightThumbProps {
  src: string | null
}

const SIZE = 'size-22 rounded-popup lg:size-30 lg:rounded-hero'

const TonightThumb = ({ src }: TonightThumbProps) =>
  src ? (
    <NetworkImage
      src={proxyUrl(src)}
      size="thumb"
      sizes="(min-width: 1024px) 120px, 88px"
      alt=""
      className={`shrink-0 ${SIZE}`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-home-tonight-control text-home-tonight-muted ${SIZE}`}
    >
      <Calendar size={32} />
    </span>
  )

export default TonightThumb
