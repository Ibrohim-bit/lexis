/**
 * Fisher-Yates (Knuth) unbiased in-place shuffle on a shallow copy.
 */
export function fisherYatesShuffle(items) {
  const copy = [...(items || [])]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
