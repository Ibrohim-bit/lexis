/**
 * src/utils/normalize.js
 *
 * Text normalization, word-cleaning, and matching utilities.
 */

import {
  buildTargetPattern,
  buildTargetRegex,
  cleanWordToken,
  matchesTargetPhrase,
} from '../../shared/elsPrompts.js'

export { buildTargetPattern, buildTargetRegex, matchesTargetPhrase }

export function normalizeText(str) {
  if (typeof str !== 'string') return ''

  return str
    .toLowerCase()
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[—–‒―−]/g, '-')
    .replace(/^[^\p{L}\p{N}'-]+|[^\p{L}\p{N}'-]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isMatch(input, targetOrVariants) {
  const normInput = normalizeText(input)
  if (!normInput) return false

  if (Array.isArray(targetOrVariants)) {
    return targetOrVariants.some(target => normalizeText(target) === normInput)
  }

  return normalizeText(targetOrVariants) === normInput
}

export function isStep1AnswerMatch(input, def) {
  if (!def) return false
  const variants = def.acceptableVariants || [def.targetWord]
  if (isMatch(input, variants)) return true
  const normInput = normalizeText(input)
  if (!normInput) return false
  return matchesTargetPhrase(normInput, variants)
}

export function createCombinedWordsRegex(words) {
  if (!Array.isArray(words) || words.length === 0) return null

  const sorted = [...new Set(
    words
      .map(w => (typeof w === 'string' ? w.trim() : ''))
      .filter(Boolean)
  )].sort((a, b) => b.length - a.length)

  if (sorted.length === 0) return null

  const patterns = sorted.map(buildTargetPattern).filter(Boolean)
  if (patterns.length === 0) return null

  return new RegExp(`\\b(${patterns.join('|')})\\b`, 'gi')
}

export function createWordRegex(word) {
  return buildTargetRegex(word, 'gi')
}

/**
 * Splits a passage into alternating plain & highlighted segments using
 * morphological phrase matching (`buildTargetRegex` / `createCombinedWordsRegex`).
 */
export function getHighlightedTextSegments(text, words) {
  if (!text) return []
  const regex = createCombinedWordsRegex(words)
  if (!regex) return [{ text, highlighted: false }]

  const parts = String(text).split(regex)
  return parts
    .filter(part => part !== '')
    .map(part => ({
      text: part,
      highlighted: matchesTargetPhrase(part, words),
    }))
}

/**
 * Cleans a single word / phrase input:
 * - Strips numbering & bullet prefixes ("1. ", "1) ", "- ", "• ")
 * - Strips parentheses and brackets
 * - Strips leading/trailing punctuation
 */
export function cleanWordInput(raw) {
  if (typeof raw !== 'string') return ''
  return cleanWordToken(raw)
}

/**
 * Splits raw user input (newline or comma separated) into cleaned unique words.
 */
export function parseWordsInput(inputText) {
  if (typeof inputText !== 'string') return []
  const cleaned = inputText
    .split(/[\n,]+/)
    .map(cleanWordInput)
    .filter(Boolean)
  return [...new Set(cleaned)]
}

/**
 * Checks whether a single cleaned word contains disallowed symbols
 * (numbers, non-Latin characters, or special symbols).
 */
export function hasDisallowedChars(word) {
  if (typeof word !== 'string' || !word.trim()) return false
  return /[@#$%*/\\_=~^<>+0-9]/.test(word) || /[^a-zA-Z\s'-]/.test(word)
}

/**
 * Validates raw multi-line / comma-separated input token-by-token so
 * valid comma-separated lists like "mitigate, curb" are NOT falsely flagged.
 */
export function hasInvalidTokens(inputText) {
  if (typeof inputText !== 'string' || !inputText.trim()) return false
  return inputText
    .split(/[\n,]+/)
    .map(cleanWordInput)
    .some(token => token && hasDisallowedChars(token))
}
