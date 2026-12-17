import { proxyUrl } from '../../../utils/imageUtils'
import NetworkImage from '../../../components/NetworkImage'

interface SearchResultThumbProps {
  url: string | null
}

const THUMB_CLASS = 'w-10 h-10 rounded-field shrink-0'

const SearchResultThumb = ({ url }: SearchResultThumbProps) => {
  const proxied = proxyUrl(url)
  if (!proxied) return <div className={`${THUMB_CLASS} bg-control`} />

  return (
    <NetworkImage src={proxied} alt="" size="thumb" className={THUMB_CLASS} />
  )
}

export default SearchResultThumb
