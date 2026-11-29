import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  cleanWordInput,
  parseWordsInput,
  hasInvalidTokens,
  isMatch,
  createWordRegex,
  getHighlightedTextSegments,
} from '../src/utils/normalize.js'
import { adaptLesson, derivePreposition } from '../src/utils/sessionAdapter.js'
import { buildWordBankFromPacks, normalizeAndSortPacks } from '../src/data/packUtils.js'
import { encodeLessonToHash, decodeLessonFromHash } from '../src/utils/shareUrl.js'
import { buildAnkiTsv, buildLessonMarkdown } from '../src/utils/exportLesson.js'
import { fisherYatesShuffle } from '../src/utils/shuffle.js'
import { TARGET_LANGUAGES } from '../src/i18n/translations.js'
import {
  buildTargetRegex,
  detectProviderFromKey,
  findMissingWords,
  fixPassagePlaceholders,
  getModelAttemptList,
  parseJsonResponse,
  runGenerateWithChat,
} from '../shared/elsPrompts.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PACKS_DIR = path.resolve(__dirname, '..', 'src', 'data', 'packs')

function loadAllCommunityPacks() {
  const files = fs.readdirSync(PACKS_DIR).filter(f => f.endsWith('.json')).sort()
  const raw = files.map(file => ({
    file,
    data: JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf8')),
  }))
  return { files, raw, sorted: normalizeAndSortPacks(raw.map(item => item.data)) }
}

test('parseWordsInput cleans bullets, numbering, brackets, and comma lists', () => {
  const raw = '1. (mitigate), 2) curb\n• rapid depletion of\n- transition to'
  assert.deepEqual(parseWordsInput(raw), [
    'mitigate',
    'curb',
    'rapid depletion of',
    'transition to',
  ])
  assert.equal(cleanWordInput('3. [insensible to]'), 'insensible to')
})

test('hasInvalidTokens allows comma-separated English words and flags invalid tokens', () => {
  assert.equal(hasInvalidTokens('mitigate, curb, transition to'), false)
  assert.equal(hasInvalidTokens('look forward to\nshort-term'), false)
  assert.equal(hasInvalidTokens('mitigate, привет'), true)
  assert.equal(hasInvalidTokens('word@123'), true)
})

test('Community JSON packs load dynamically and build a 30-word A1-C2 bank', () => {
  const { files, sorted } = loadAllCommunityPacks()
  assert.ok(files.length >= 4, 'Expected at least 4 community JSON packs in src/data/packs/')
  assert.equal(sorted.length, files.length)

  const wordBank = buildWordBankFromPacks(sorted)
  assert.ok(wordBank.length >= 30, 'Expected at least 30 CEFR words across packs')
  const levels = new Set(wordBank.map(item => item.level))
  for (const lvl of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
    assert.ok(levels.has(lvl), `Missing CEFR level ${lvl}`)
  }
})

test('Every JSON file in src/data/packs/ satisfies strict ELS schema, 10 words, chronological order, and translations', () => {
  const { raw } = loadAllCommunityPacks()
  const requiredLangs = TARGET_LANGUAGES.map(l => l.code)

  for (const { file, data: pack } of raw) {
    assert.ok(pack.id && typeof pack.id === 'string', `${file}: missing string id`)
    assert.ok(pack.badge && typeof pack.badge === 'string', `${file}: missing badge`)
    assert.ok(pack.title?.en, `${file}: missing title.en`)
    assert.ok(pack.subtitle?.en, `${file}: missing subtitle.en`)
    assert.ok(Array.isArray(pack.wordLevels) && pack.wordLevels.length === 10, `${file}: wordLevels must have 10 items`)

    const { topic, step1_passage, step1_matching, step2_collocations, step3_quiz } = pack.lesson || {}
    assert.ok(topic && typeof topic === 'string', `${file}: missing lesson.topic`)
    assert.ok(step1_passage && typeof step1_passage === 'string', `${file}: missing lesson.step1_passage`)
    assert.equal(step1_matching?.length, 10, `${file}: step1_matching must have 10 items`)
    assert.equal(step2_collocations?.length, 10, `${file}: step2_collocations must have 10 items`)
    assert.equal(step3_quiz?.length, 10, `${file}: step3_quiz must have 10 items`)

    // Strict chronological appearance in step1_passage
    let prevIndex = -1
    for (const def of step1_matching) {
      assert.ok(def.target_word && def.definition, `${file}: invalid step1_matching item`)
      const regex = createWordRegex(def.target_word)
      const match = regex.exec(step1_passage)
      assert.ok(match, `${file}: "${def.target_word}" missing verbatim from step1_passage`)
      assert.ok(
        match.index > prevIndex,
        `${file}: "${def.target_word}" at ${match.index} violates chronological order (prev ${prevIndex})`
      )
      prevIndex = match.index
    }

    // Collocations must have translations (en required for community PRs, all 6 for built-in packs)
    const isBuiltIn = ['mixed-a1-c2', 'a1-a2', 'b1-b2', 'c1-c2'].includes(pack.id)
    for (const col of step2_collocations) {
      assert.ok(col.word && col.chunk, `${file}: collocation missing word or chunk`)
      if (isBuiltIn) {
        for (const lang of requiredLangs) {
          assert.ok(col.translations?.[lang]?.trim(), `${file}: "${col.chunk}" missing translation for ${lang}`)
        }
      } else {
        assert.ok(col.translations?.en?.trim() || col.translation?.trim(), `${file}: "${col.chunk}" missing English translation/gloss`)
      }
    }

    for (const q of step3_quiz) {
      assert.equal(typeof q.sentence_before, 'string', `${file}: quiz missing sentence_before`)
      assert.equal(typeof q.sentence_after, 'string', `${file}: quiz missing sentence_after`)
      assert.ok(Array.isArray(q.accepted_answers) && q.accepted_answers.length > 0, `${file}: quiz missing accepted_answers`)
      assert.ok(isMatch(q.accepted_answers[0], q.accepted_answers))
    }
  }
})

test('adaptLesson maps target language translations cleanly', () => {
  const { sorted } = loadAllCommunityPacks()
  const ruSession = adaptLesson(sorted[0].lesson, 'ru')
  const enSession = adaptLesson(sorted[0].lesson, 'en')

  assert.equal(ruSession.definitions.length, 10)
  assert.equal(ruSession.collocations.length, 10)
  assert.equal(ruSession.recallQuestions.length, 10)
  assert.notEqual(ruSession.collocations[0].translation, enSession.collocations[0].translation)
  assert.equal(derivePreposition('rapid depletion of natural resources'), 'of')
})

test('shareUrl compresses and round-trips a full lesson via #lesson= hash', async () => {
  const { sorted } = loadAllCommunityPacks()
  const original = sorted[0].lesson
  const hash = await encodeLessonToHash(original)
  assert.ok(hash.startsWith('#lesson='))

  const decoded = await decodeLessonFromHash(hash)
  assert.ok(decoded)
  assert.equal(decoded.topic, original.topic)
  assert.equal(decoded.step1_passage, original.step1_passage)
  assert.equal(decoded.step1_matching.length, 10)
  assert.equal(decoded.step3_quiz.length, 10)
  assert.equal(await decodeLessonFromHash('#other=123'), null)
})

test('exportLesson produces valid Anki TSV and Notion/Obsidian Markdown', () => {
  const { sorted } = loadAllCommunityPacks()
  const session = adaptLesson(sorted[0].lesson, 'ru')

  const tsv = buildAnkiTsv(session)
  const rows = tsv.split('\n')
  assert.equal(rows.length, 10)
  for (const row of rows) {
    const cols = row.split('\t')
    assert.equal(cols.length, 2)
    assert.ok(cols[0].includes('[...]'))
    assert.ok(cols[1].includes('Chunk:'))
  }

  const md = buildLessonMarkdown(session)
  assert.ok(md.startsWith(`# ${session.topic}`))
  assert.ok(md.includes('## Academic Passage'))
  assert.ok(md.includes('| Target Word | Collocation / Chunk | Preposition | Translation / Note |'))
})

test('shared ELS prompt helpers parse JSON, fix $N placeholders, and retry omitted words', async () => {
  const fenced = 'Here is JSON:\n```json\n{"ok":true,"issues":[]}\n```'
  assert.deepEqual(parseJsonResponse(fenced), { ok: true, issues: [] })

  const fixed = fixPassagePlaceholders('We must $1 risks and promote $2 options.', [
    { target_word: 'mitigate' },
    { target_word: 'viable' },
  ], ['mitigate', 'viable'])
  assert.equal(fixed, 'We must mitigate risks and promote viable options.')

  let calls = 0
  const mockChat = async () => {
    calls++
    if (calls === 1) {
      return JSON.stringify({
        topic: 'Test',
        step1_passage: 'Only mitigate appears here.',
        step1_matching: [{ target_word: 'mitigate', definition: 'reduce' }],
        step2_collocations: [{ word: 'mitigate', chunk: 'mitigate risks', translation: 'смягчить риски' }],
        step3_quiz: [{ id: 1, sentence_before: 'Help ', sentence_after: ' risks.', accepted_answers: ['mitigate'] }],
      })
    }
    return JSON.stringify({
      topic: 'Test',
      step1_passage: 'Both mitigate and viable appear here.',
      step1_matching: [
        { target_word: 'mitigate', definition: 'reduce' },
        { target_word: 'viable', definition: 'workable' },
      ],
      step2_collocations: [],
      step3_quiz: [],
    })
  }

  const res = await runGenerateWithChat(mockChat, ['mitigate', 'viable'], 'ru')
  assert.equal(calls, 2)
  assert.ok(res.step1_passage.includes('viable'))
  assert.equal(res.warnings, undefined)
})

test('fisherYatesShuffle returns a non-mutating permutation of all input items', () => {
  const original = ['rec-1', 'rec-2', 'rec-3', 'rec-4', 'rec-5', 'rec-6']
  const snapshot = [...original]
  const shuffled = fisherYatesShuffle(original)

  assert.deepEqual(original, snapshot, 'Input array must not be mutated')
  assert.equal(shuffled.length, original.length)
  assert.deepEqual([...shuffled].sort(), [...original].sort())
})

test('buildTargetRegex, findMissingWords, and highlighter match inflected phrasal verbs', () => {
  const passage =
    'Clean energy contributes to resilience, teams adapted to changes, citizens are looking forward to stability, and researchers found out why droughts tried every system and stopped growth.'

  const missing = findMissingWords(passage, [
    'contribute to',
    'adapt to',
    'look forward to',
    'find out',
    'try',
    'stop',
  ])
  assert.deepEqual(missing, [])

  const regex = buildTargetRegex('contribute to', 'gi')
  assert.ok(regex)
  assert.equal(passage.match(regex)?.[0], 'contributes to')

  const segments = getHighlightedTextSegments(passage, ['contribute to', 'look forward to'])
  const highlightedTexts = segments.filter(s => s.highlighted).map(s => s.text)
  assert.deepEqual(highlightedTexts, ['contributes to', 'looking forward to'])
})

test('detectProviderFromKey and getModelAttemptList resolve providers and Groq fallback chain', () => {
  assert.equal(detectProviderFromKey('gsk_abc123')?.id, 'groq')
  assert.equal(detectProviderFromKey('gsk_abc123')?.defaultModel, 'openai/gpt-oss-120b')
  assert.equal(detectProviderFromKey('sk-or-v1-abc')?.id, 'openrouter')
  assert.equal(detectProviderFromKey('sk-or-v1-abc')?.defaultModel, 'openrouter/free')
  assert.equal(detectProviderFromKey('AIzaSyTestKey')?.id, 'gemini')
  assert.equal(detectProviderFromKey('AIzaSyTestKey')?.defaultModel, 'gemini-2.5-flash')
  assert.equal(detectProviderFromKey('sk-proj-xyz')?.id, 'openai')
  assert.equal(detectProviderFromKey('sk-proj-xyz')?.defaultModel, 'gpt-4o-mini')

  assert.deepEqual(getModelAttemptList('groq', ''), [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b',
  ])
  assert.deepEqual(getModelAttemptList('gemini', ''), ['gemini-2.5-flash'])
})
