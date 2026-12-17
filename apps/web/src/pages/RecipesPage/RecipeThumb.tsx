import NetworkImage from '../../components/NetworkImage'

interface RecipeThumbProps {
  src: string
}

// Decorative: the card's title button already names the recipe.
const RecipeThumb = ({ src }: RecipeThumbProps) => (
  <NetworkImage
    src={src}
    alt=""
    size="thumb"
    className="w-16 h-16 rounded-lg shrink-0"
  />
)

export default RecipeThumb
