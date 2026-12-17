import NetworkImage, {
  type NetworkImageSize,
} from '../../components/NetworkImage'

interface RecipeThumbProps {
  src: string | null | undefined
  alt: string
  className?: string
  size?: NetworkImageSize
}

const RecipeThumb = ({ src, alt, className = '', size }: RecipeThumbProps) => (
  <NetworkImage src={src} alt={alt} size={size} className={className} />
)

export default RecipeThumb
