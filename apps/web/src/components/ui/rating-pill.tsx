import { RATING_HINT, ratingLabel, ratingTone } from "@/lib/rating";

// Valuation-position label on a soft tone (blue = below fair value, grey =
// near, amber = above). Never green/red: those mean up/down in price.
export function RatingPill({
  code,
  small = false,
}: {
  code?: string | null;
  small?: boolean;
}) {
  return (
    <span
      className={`rating-pill tone-${ratingTone(code)}${small ? " small" : ""}`}
      title={RATING_HINT}
    >
      {ratingLabel(code)}
    </span>
  );
}
