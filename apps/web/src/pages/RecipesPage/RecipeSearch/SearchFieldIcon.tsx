import { Search } from 'react-feather'
import SparkleIcon from './SparkleIcon'

interface SearchFieldIconProps {
  hasQuery: boolean
}

const ICON_CLASS = 'absolute left-3.5 w-[18px] h-[18px] pointer-events-none'

const SearchFieldIcon = ({ hasQuery }: SearchFieldIconProps) => {
  if (hasQuery) return <Search className={`${ICON_CLASS} text-ink`} />

  return <SparkleIcon className={`${ICON_CLASS} text-action`} />
}

export default SearchFieldIcon
