/**
 * src/utils/exportLesson.js
 *
 * Export lessons cleanly to Anki (.tsv) and Notion/Obsidian Markdown.
 */

import { isMatch, normalizeText } from './normalize.js'

function cleanCell(text) {
  return String(text || '')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeMdCell(text) {
  return cleanCell(text).replace(/\|/g, '\\|')
}

function findMatchingItem(list, targetWord, fallbackIdx, keySelector) {
  const norm = normalizeText(targetWord)
  const exact = list.find(item => normalizeText(keySelector(item)) === norm)
  if (exact) return exact
  return list[fallbackIdx] || null
}

/**
 * Generates Tab-Separated Values (Front \t Back) for Anki import.
 * Front: Step 3 recall sentence with [...] + definition hint.
 * Back: Target word, academic chunk, translation, and definition.
 */
export function buildAnkiTsv(session) {
  if (!session) return ''
  const questions = session.recallQuestions || []
  const definitions = session.definitions || []
  const collocations = session.collocations || []

  const rows = questions.map((q, idx) => {
    const word = q.correctWord || q.acceptableVariants?.[0] || ''
    const def = definitions.find(d => isMatch(word, d.acceptableVariants || d.targetWord)) || definitions[idx]
    const col = findMatchingItem(collocations, def?.targetWord || word, idx, c => c.targetWord)

    const sentenceWithBlank = cleanCell(`${q.sentenceBefore}[...]${q.sentenceAfter}`)
    const hintPart = def?.definition ? ` (${cleanCell(def.definition)})` : ''
    const front = `${sentenceWithBlank}${hintPart}`

    const backParts = [cleanCell(word)]
    if (col?.chunk) {
      const trans = col.translation ? ` — ${cleanCell(col.translation)}` : ''
      backParts.push(`Chunk: ${cleanCell(col.chunk)}${trans}`)
    }
    if (def?.definition) {
      backParts.push(`Def: ${cleanCell(def.definition)}`)
    }

    return `${front}\t${backParts.join(' | ')}`
  })

  return rows.join('\n')
}

export function downloadAnkiTsv(session) {
  const tsv = buildAnkiTsv(session)
  const dateStamp = new Date().toISOString().slice(0, 10)
  const blob = new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `lexis-anki-${dateStamp}.tsv`
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * Generates a structured Notion/Obsidian Markdown summary of the lesson.
 */
export function buildLessonMarkdown(session) {
  if (!session) return ''
  const title = session.topic || 'Lexis Lesson'
  const passage = session.text || ''
  const collocations = session.collocations || []

  const lines = [
    `# ${title}`,
    '',
    '## Academic Passage',
    '',
    passage,
    '',
    '## Collocations & Dependent Prepositions',
    '',
    '| Target Word | Collocation / Chunk | Preposition | Translation / Note |',
    '| --- | --- | --- | --- |',
  ]

  for (const col of collocations) {
    lines.push(
      `| ${escapeMdCell(col.targetWord)} | ${escapeMdCell(col.chunk)} | ${escapeMdCell(col.preposition || '—')} | ${escapeMdCell(col.translation)} |`
    )
  }

  return lines.join('\n')
}

export async function copyLessonMarkdown(session) {
  const md = buildLessonMarkdown(session)
  await navigator.clipboard.writeText(md)
  return md
}
