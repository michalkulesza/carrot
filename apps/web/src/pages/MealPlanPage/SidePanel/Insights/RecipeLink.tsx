interface RecipeLinkProps {
  title: string
  onOpen: () => void
}

const RecipeLink = ({ title, onOpen }: RecipeLinkProps) => (
  <button
    type="button"
    onClick={onOpen}
    className="cursor-pointer rounded-sm font-bold underline-offset-2 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none"
  >
    {title}
  </button>
)

export default RecipeLink
