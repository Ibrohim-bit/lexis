/**
 * src/data/packUtils.js
 *
 * Pure helpers to normalize, sort, and build a unified CEFR word bank from modular
 * community JSON packs in src/data/packs/. Kept free of Vite-only macros so Node tests
 * and browser bundles share the exact same logic.
 */

const LEVEL_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 }

export function levelToTier(level) {
  if (level === 'A1' || level === 'A2') return 'a1-a2'
  if (level === 'B1' || level === 'B2') return 'b1-b2'
  return 'c1-c2'
}

export function normalizeAndSortPacks(rawPacks) {
  return [...rawPacks]
    .filter(p => p && p.id && p.lesson)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.id).localeCompare(String(b.id)))
}

export function buildWordBankFromPacks(packs) {
  const seen = new Map()
  for (const pack of packs) {
    for (const item of pack.wordLevels || []) {
      const word = String(item?.word || '').trim()
      if (!word) continue
      const key = word.toLowerCase()
      const level = String(item?.level || 'B2').toUpperCase()
      if (!seen.has(key)) {
        seen.set(key, {
          word,
          level,
          tier: levelToTier(level),
        })
      }
    }
  }

  return [...seen.values()].sort(
    (a, b) => (LEVEL_RANK[a.level] ?? 99) - (LEVEL_RANK[b.level] ?? 99) || a.word.localeCompare(b.word)
  )
}
