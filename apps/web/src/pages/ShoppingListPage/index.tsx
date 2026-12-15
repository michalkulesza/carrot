import {
  DESKTOP_QUERY,
  useMediaQuery,
} from '../../components/Auth/FeatureOrbit/useMediaQuery'
import DesktopLayout from './DesktopLayout'
import PhoneLayout from './PhoneLayout'

const ShoppingListPage = () => {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  return isDesktop ? <DesktopLayout /> : <PhoneLayout />
}

export default ShoppingListPage
