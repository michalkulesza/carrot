import { Link } from 'react-router-dom'
import { FOCUS_RING, getFadeClass } from './styles'

interface SidebarLogoProps {
  folded: boolean
}

const SidebarLogo = ({ folded }: SidebarLogoProps) => (
  <Link
    to="/"
    aria-label="Carrot"
    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-1 ${FOCUS_RING}`}
  >
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-badge bg-gradient-to-br from-action-hover to-action">
      <img src="/favicon.svg" alt="" className="h-full w-full" />
    </span>
    <span
      aria-hidden={folded}
      className={`text-title font-extrabold tracking-tight text-sidebar-ink ${getFadeClass(folded)}`}
    >
      carrot
    </span>
  </Link>
)

export default SidebarLogo
