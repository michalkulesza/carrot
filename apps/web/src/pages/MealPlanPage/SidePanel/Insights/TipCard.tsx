interface TipCardProps {
  text: string
}

const TipCard = ({ text }: TipCardProps) => (
  <div className="flex gap-2.5 rounded-xl bg-action-tint p-3 text-[13px] leading-snug text-action-tint-ink">
    <span aria-hidden="true">💡</span>
    <p>{text}</p>
  </div>
)

export default TipCard
