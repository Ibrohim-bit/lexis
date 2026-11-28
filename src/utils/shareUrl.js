/**
 * src/utils/shareUrl.js
 *
 * Serverless URL sharing for lessons using native CompressionStream('deflate-raw')
 * + base64url encoding into #lesson=<encoded_data>, with UTF-8/URI fallback.
 */

const HASH_PREFIX = '#lesson='

function bytesToBase64Url(bytes) {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(b64url) {
  const base64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function runStreamTransform(bytes, stream) {
  const writer = stream.writable.getWriter()
  writer.write(bytes)
  writer.close()

  const reader = stream.readable.getReader()
  const chunks = []
  let total = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    total += value.byteLength
  }

  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

/** Keep only essential canonical fields so share links stay compact. */
export function compactLessonPayload(lesson) {
  if (!lesson || typeof lesson !== 'object') return null

  // Support both raw lesson shape and adapted session shape
  const passage = lesson.step1_passage || lesson.text || lesson.passage || ''
  const rawMatching = lesson.step1_matching || lesson.definitions || []
  const rawCollocations = lesson.step2_collocations || lesson.collocations || []
  const rawQuiz = lesson.step3_quiz || lesson.recallQuestions || []

  return {
    topic: lesson.topic || 'Shared ELS Lesson',
    step1_passage: passage,
    step1_matching: rawMatching.map(m => ({
      target_word: m.target_word || m.targetWord || m.word || '',
      definition: m.definition || m.meaning || '',
    })),
    step2_collocations: rawCollocations.map(c => ({
      word: c.word || c.targetWord || c.target_word || '',
      chunk: c.chunk || c.phrase || '',
      ...(c.preposition ? { preposition: c.preposition } : {}),
      ...(c.translations
        ? { translations: c.translations }
        : { translation: c.translation || c.russian_translation || '' }),
    })),
    step3_quiz: rawQuiz.map((q, idx) => ({
      id: q.id ?? idx + 1,
      sentence_before: q.sentence_before ?? q.sentenceBefore ?? '',
      sentence_after: q.sentence_after ?? q.sentenceAfter ?? '',
      accepted_answers: q.accepted_answers || q.acceptableVariants || [q.correctWord || ''].filter(Boolean),
    })),
  }
}

export async function encodeLessonToHash(lesson) {
  const payload = compactLessonPayload(lesson)
  const json = JSON.stringify(payload)
  const utf8Bytes = new TextEncoder().encode(json)

  if (typeof CompressionStream !== 'undefined') {
    try {
      const compressed = await runStreamTransform(utf8Bytes, new CompressionStream('deflate-raw'))
      return `${HASH_PREFIX}z.${bytesToBase64Url(compressed)}`
    } catch {
      // Fall through to plain base64url fallback
    }
  }

  try {
    return `${HASH_PREFIX}p.${bytesToBase64Url(utf8Bytes)}`
  } catch {
    return `${HASH_PREFIX}u.${encodeURIComponent(json)}`
  }
}

export async function decodeLessonFromHash(hash) {
  if (typeof hash !== 'string' || !hash.includes('lesson=')) return null

  const idx = hash.indexOf('lesson=')
  const raw = hash.slice(idx + 'lesson='.length).trim()
  if (!raw) return null

  let jsonStr

  if (raw.startsWith('z.')) {
    if (typeof DecompressionStream === 'undefined') return null
    const compressed = base64UrlToBytes(raw.slice(2))
    const decompressed = await runStreamTransform(compressed, new DecompressionStream('deflate-raw'))
    jsonStr = new TextDecoder().decode(decompressed)
  } else if (raw.startsWith('p.')) {
    const bytes = base64UrlToBytes(raw.slice(2))
    jsonStr = new TextDecoder().decode(bytes)
  } else if (raw.startsWith('u.')) {
    jsonStr = decodeURIComponent(raw.slice(2))
  } else {
    // Support unprefixed deflate-raw or UTF-8 base64url payloads
    const bytes = base64UrlToBytes(raw)
    if (typeof DecompressionStream !== 'undefined') {
      try {
        const decompressed = await runStreamTransform(bytes, new DecompressionStream('deflate-raw'))
        jsonStr = new TextDecoder().decode(decompressed)
      } catch {
        jsonStr = new TextDecoder().decode(bytes)
      }
    } else {
      jsonStr = new TextDecoder().decode(bytes)
    }
  }

  const parsed = JSON.parse(jsonStr)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.step1_passage ||
    !Array.isArray(parsed.step1_matching) ||
    parsed.step1_matching.length === 0
  ) {
    return null
  }
  return parsed
}

export async function buildLessonShareUrl(lesson) {
  const hash = await encodeLessonToHash(lesson)
  return `${window.location.origin}${window.location.pathname}${hash}`
}
