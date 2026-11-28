/**
 * shared/elsPrompts.js
 *
 * Shared pure-ESM ELS prompts, provider presets, JSON parser, passage post-processors,
 * and orchestration runners shared by Express (server/) and browser fallback (src/api/client.js).
 */

export const MAX_WORDS = 25

export const PROVIDERS = {
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'qwen/qwen3.8-27b',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'qwen/qwen-2.5-72b-instruct',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
  },
}

const TRANSLATION_TARGETS = {
  ru: 'clear, natural Russian translation of this specific chunk',
  uk: 'clear, natural Ukrainian translation of this specific chunk',
  es: 'clear, natural Spanish translation of this specific chunk',
  de: 'clear, natural German translation of this specific chunk',
  tr: 'clear, natural Turkish translation of this specific chunk',
  en: 'concise plain-English paraphrase or usage note (under 8 words)',
}

export function buildValidatePrompt(uiLang = 'en') {
  const isRu = uiLang === 'ru'
  const reasonLang = isRu ? 'Russian' : 'English'
  const examples = isRu
    ? {
        nonEnglish: 'Слово не на английском языке',
        profanity: 'Недопустимая или ненормативная лексика',
        gibberish: 'Несуществующее слово или случайный набор букв',
        broken: 'Слово написано с грубой ошибкой или не существует',
      }
    : {
        nonEnglish: 'Word is not in English',
        profanity: 'Offensive or inappropriate language',
        gibberish: 'Random characters or non-word string',
        broken: 'Severe spelling error or non-existent English word',
      }

  return `
You are a strict input validator for an English vocabulary trainer.

Given a list of words or phrases, inspect every single item and return a strict JSON object:
{
  "ok": true,
  "issues": []
}
OR if problems are detected:
{
  "ok": false,
  "issues": [
    { "word": "problematic item", "reason": "Concise explanation in ${reasonLang}" }
  ]
}

Validation Rules — flag an item if ANY of the following apply:
1. Not English: Written in Cyrillic, Russian, or any other non-English script (e.g. "привет"). Reason: "${examples.nonEnglish}"
2. Profanity / Offensive: Vulgarity, slurs, or hate speech in any language. Reason: "${examples.profanity}"
3. Gibberish / Random symbols: Meaningless keyboard mash or random numbers (e.g. "asdfghjk", "12345"). Reason: "${examples.gibberish}"
4. Severely broken English: Non-existent English words or unrecognizable typos. Reason: "${examples.broken}"

Do NOT flag:
- Legitimate English words of any CEFR level (A1 to C2), phrasal verbs, idioms, dependent prepositions, or academic collocations (e.g. "look forward to", "insensible to", "rapid depletion of", "mitigate").

Set "ok" to true ONLY when "issues" array is empty.
Output valid JSON only.
`.trim()
}

export function buildGeneratePrompt(targetLang = 'ru') {
  const translationDesc = TRANSLATION_TARGETS[targetLang] || TRANSLATION_TARGETS.en

  return `
You are an elite Cambridge IELTS Academic curriculum designer specializing in the English Through Reading (ELS) pedagogical methodology.
Given a list of target vocabulary words (any CEFR level A1-C2), create a cohesive learning module in strict JSON format.

JSON Schema:
{
  "topic": "Concise topic title (e.g. Energy Transition & Environmental Action)",
  "step1_passage": "A coherent, engaging academic or editorial passage (130-190 words) naturally incorporating ALL target words in context.",
  "step1_matching": [
    {
      "definition": "Concise English definition matching the word in context",
      "target_word": "exact verbatim word/phrase from user input"
    }
  ],
  "step2_collocations": [
    {
      "word": "exact target word",
      "chunk": "natural high-yield collocation or dependent preposition pattern (e.g. rapid depletion of resources, rely on data)",
      "translation": "${translationDesc}"
    }
  ],
  "step3_quiz": [
    {
      "id": 1,
      "sentence_before": "Text before blank ",
      "sentence_after": " text after blank.",
      "accepted_answers": ["exact word", "valid minor inflection 1"]
    }
  ]
}

STRICT METHODOLOGY RULES (MANDATORY):
1. CHRONOLOGICAL ORDER (ELS METHOD):
   Words in step1_matching MUST appear in the EXACT chronological order in which they first appear in step1_passage.
   First definition = first target word encountered in the text, second = second, etc.

2. STRICT VERBATIM FORMS:
   Use the EXACT form of each target word provided by the user. Do NOT change parts of speech or inflect the words inside step1_passage so learners can match them directly (e.g. do NOT turn 'mitigate' into 'mitigating', or 'reluctant' into 'reluctance').

3. NO SYNONYM SUBSTITUTION:
   Never substitute user target words with synonyms. Every single target word MUST appear verbatim in step1_passage, step1_matching, step2_collocations, and step3_quiz.

4. INFLECTION FALLBACK IN STEP 3:
   In step3_quiz, accepted_answers must be an array starting with the exact target word plus valid inevitable inflections or UK/US spelling variants (e.g. ["subsidize", "subsidise"]).

5. COHERENT LEVEL-APPROPRIATE CONTEXT:
   Match the passage tone to the vocabulary level (accessible clear English for A1-B1, authentic IELTS Academic reading style for B2-C2) with helpful context clues.

6. QUIZ SPECIFICATIONS:
   - Exactly one question per user target word in step3_quiz.
   - Split cleanly into sentence_before and sentence_after (preserving trailing/leading spaces cleanly).
   - No hints inside sentences — pure active recall.
   - Output RAW JSON ONLY — no markdown wrappers or prose.

7. ABSOLUTELY NO PLACEHOLDERS IN PASSAGE:
   - step1_passage MUST contain the FULL readable text with ALL target words written out normally in full.
   - NEVER use $1, $2, ___, [WORD], or **word** markers in step1_passage.
`.trim()
}

export function cleanWordToken(w) {
  return String(w)
    .replace(/^\s*(?:\d+[.):-]|\*|-|•|–|—)\s*/, '')
    .replace(/[()[\]{}]/g, '')
    .replace(/^[,.;:'"]+|[,.;:'"]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripCodeFences(text) {
  return String(text)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim()
}

export function parseJsonResponse(raw) {
  const cleaned = stripCodeFences(raw)
  try {
    return JSON.parse(cleaned)
  } catch {
    const firstBrace = cleaned.indexOf('{')
    const lastBrace = cleaned.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1))
      } catch {
        // fall through
      }
    }
    const err = new Error('The AI model returned invalid JSON. Please try generating again.')
    err.status = 502
    throw err
  }
}

export function findMissingWords(passage, words) {
  const lower = String(passage || '').toLowerCase()
  return words.filter(w => !lower.includes(w.toLowerCase()))
}

export function fixPassagePlaceholders(passage, matching, cleanedWords) {
  const hasNumberedPlaceholders = /\$\d+/.test(passage)
  if (!hasNumberedPlaceholders) return passage

  const hasGenericPlaceholders = /\$1/.test(passage) && (passage.match(/\$1/g) || []).length > 1
  const matchingWords = matching.map(m => m.target_word || m.targetWord || m.word || '')

  if (hasGenericPlaceholders && new Set(passage.match(/\$\d+/g)).size === 1) {
    let wordIdx = 0
    return passage.replace(/\$1/g, () => {
      const word = matchingWords[wordIdx] || cleanedWords[wordIdx] || '[word]'
      wordIdx++
      return word
    })
  }

  return passage.replace(/\$(\d+)/g, (match, numStr) => {
    const idx = parseInt(numStr, 10) - 1
    if (idx >= 0 && idx < matchingWords.length && matchingWords[idx]) {
      return matchingWords[idx]
    }
    if (idx >= 0 && idx < cleanedWords.length) {
      return cleanedWords[idx]
    }
    return match
  })
}

export async function runValidateWithChat(chatFn, words, uiLang = 'en') {
  const cleanedWords = words.map(w => String(w).trim()).filter(Boolean)
  if (cleanedWords.length === 0) {
    const err = new Error('words list is empty')
    err.status = 400
    throw err
  }
  if (cleanedWords.length > MAX_WORDS) {
    const err = new Error(`Maximum ${MAX_WORDS} words per session`)
    err.status = 400
    throw err
  }

  const raw = await chatFn(
    [
      { role: 'system', content: buildValidatePrompt(uiLang) },
      { role: 'user', content: `Words to validate:\n${cleanedWords.map((w, i) => `${i + 1}. ${w}`).join('\n')}` },
    ],
    { temperature: 0.1, json: true }
  )

  let result
  try {
    result = parseJsonResponse(raw)
  } catch {
    result = { ok: true, issues: [] }
  }

  if (typeof result.ok !== 'boolean') {
    result.ok = !result.issues || result.issues.length === 0
  }
  if (!Array.isArray(result.issues)) {
    result.issues = []
  }
  return result
}

export async function runGenerateWithChat(chatFn, words, targetLang = 'ru') {
  const cleanedWords = [...new Set(words.map(cleanWordToken).filter(Boolean))]
  if (cleanedWords.length === 0) {
    const err = new Error('words list is empty after cleaning')
    err.status = 400
    throw err
  }
  if (cleanedWords.length > MAX_WORDS) {
    const err = new Error(`Maximum ${MAX_WORDS} words per session`)
    err.status = 400
    throw err
  }

  const systemPrompt = buildGeneratePrompt(targetLang)
  const numberedWords = cleanedWords.map((w, i) => `${i + 1}. ${w}`).join('\n')

  const raw = await chatFn(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `Target words:\n${numberedWords}` },
    ],
    { temperature: 0.25, json: true }
  )

  let lesson = parseJsonResponse(raw)
  if (lesson.step1_passage) {
    lesson.step1_passage = fixPassagePlaceholders(lesson.step1_passage, lesson.step1_matching || [], cleanedWords)
  }

  let missingWords = findMissingWords(lesson.step1_passage, cleanedWords)

  if (missingWords.length > 0) {
    const retryRaw = await chatFn(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Target words:\n${numberedWords}` },
        { role: 'assistant', content: JSON.stringify(lesson) },
        {
          role: 'user',
          content: `Your previous response omitted these exact target words from step1_passage: ${missingWords.join(', ')}. Rewrite the complete JSON so EVERY target word appears verbatim in step1_passage and matches step1_matching in exact chronological order.`,
        },
      ],
      { temperature: 0.2, json: true }
    )
    try {
      const retried = parseJsonResponse(retryRaw)
      if (retried.step1_passage) {
        retried.step1_passage = fixPassagePlaceholders(retried.step1_passage, retried.step1_matching || [], cleanedWords)
        const retryMissing = findMissingWords(retried.step1_passage, cleanedWords)
        if (retryMissing.length <= missingWords.length) {
          lesson = retried
          missingWords = retryMissing
        }
      }
    } catch {
      // Keep initial lesson if retry output wasn't valid JSON
    }
  }

  if (!lesson.step1_passage || !Array.isArray(lesson.step1_matching) || lesson.step1_matching.length === 0) {
    const err = new Error('Generated lesson was incomplete. Please try again.')
    err.status = 502
    throw err
  }

  return {
    ...lesson,
    ...(missingWords.length > 0 ? { warnings: { missingWords } } : {}),
  }
}
