/**
 * shared/elsPrompts.js
 *
 * Shared pure-ESM ELS prompts, provider presets, JSON parser, passage post-processors,
 * and orchestration runners shared by Express (server/) and browser fallback (src/api/client.js).
 */

export const MAX_WORDS = 25

export const GROQ_MODEL_CHAIN = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
]

export const FREE_MODEL_CHAIN = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
]

export const PROVIDERS = {
  groq: {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    models: GROQ_MODEL_CHAIN,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
  },
}

export function detectProviderFromKey(apiKey) {
  const trimmed = String(apiKey || '').trim()
  if (!trimmed) return null
  if (trimmed.startsWith('gsk_')) return PROVIDERS.groq
  if (trimmed.startsWith('sk-or-')) return PROVIDERS.openrouter
  if (trimmed.startsWith('AIza')) return PROVIDERS.gemini
  if (trimmed.startsWith('sk-')) return PROVIDERS.openai
  return null
}

export function normalizeBaseUrl(url) {
  return String(url || '')
    .trim()
    .replace(/\/chat\/completions\/?$/i, '')
    .replace(/\/models\/?$/i, '')
    .replace(/\/+$/, '')
}

export function buildChatCompletionsUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/chat/completions`
}

export function buildModelsListUrl(baseUrl) {
  return `${normalizeBaseUrl(baseUrl)}/models`
}

export function supportsLowReasoning(providerId, modelName) {
  return providerId === 'groq' || /gpt-oss|qwen3/i.test(String(modelName || ''))
}

export function getModelAttemptList(providerId, preferredModel, chain = GROQ_MODEL_CHAIN) {
  const preset = PROVIDERS[providerId]
  const primary = String(preferredModel || '').trim() || preset?.defaultModel || 'openai/gpt-oss-120b'
  if (providerId !== 'groq') return [primary]
  return [...new Set([primary, ...chain].filter(Boolean))]
}

const TRANSLATION_TARGETS = {
  ru: 'terse Russian translation (1-4 words)',
  uk: 'terse Ukrainian translation (1-4 words)',
  es: 'terse Spanish translation (1-4 words)',
  de: 'terse German translation (1-4 words)',
  tr: 'terse Turkish translation (1-4 words)',
  en: 'terse English gloss (under 5 words)',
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
You are an IELTS Academic curriculum designer for the English Through Reading (ELS) method.
Create a compact JSON learning module keeping total output under ~500 tokens.

JSON Schema:
{
  "topic": "Short topic title (3-6 words)",
  "step1_passage": "Cohesive passage (110-150 words) naturally containing ALL target words.",
  "step1_matching": [
    {
      "definition": "Ultra-concise gloss (5-9 words max)",
      "target_word": "exact target word/phrase"
    }
  ],
  "step2_collocations": [
    {
      "word": "exact target word",
      "chunk": "short natural collocation (2-5 words)",
      "translation": "${translationDesc}"
    }
  ],
  "step3_quiz": [
    {
      "id": 1,
      "sentence_before": "Text before blank ",
      "sentence_after": " text after blank.",
      "accepted_answers": ["exact word", "valid inflection"]
    }
  ]
}

MANDATORY RULES:
1. CHRONOLOGICAL ORDER: step1_matching MUST follow exact first-appearance order in step1_passage.
2. ALL TARGETS PRESENT: Every user word/phrase must appear in step1_passage, step1_matching, step2_collocations, and step3_quiz (natural verb/plural inflections allowed in context; keep definitions/glosses terse).
3. NO SYNONYMS OR PLACEHOLDERS: Never replace target words with synonyms or use $1, ___, [WORD], or **markers** in step1_passage.
4. STEP 3 QUIZ: One short sentence (10-15 words) per target word; no hints inside sentences. Output valid RAW JSON only.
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

const IRREGULAR_BY_BASE = {
  arise: ['arose', 'arisen'],
  bear: ['bore', 'borne', 'born'],
  become: ['became'],
  begin: ['began', 'begun'],
  break: ['broke', 'broken'],
  bring: ['brought'],
  build: ['built'],
  buy: ['bought'],
  catch: ['caught'],
  choose: ['chose', 'chosen'],
  come: ['came'],
  deal: ['dealt'],
  do: ['did', 'done', 'does'],
  draw: ['drew', 'drawn'],
  drive: ['drove', 'driven'],
  eat: ['ate', 'eaten'],
  fall: ['fell', 'fallen'],
  feel: ['felt'],
  fight: ['fought'],
  find: ['found'],
  fly: ['flew', 'flown'],
  forbid: ['forbade', 'forbidden'],
  forget: ['forgot', 'forgotten'],
  forgive: ['forgave', 'forgiven'],
  freeze: ['froze', 'frozen'],
  get: ['got', 'gotten'],
  give: ['gave', 'given'],
  go: ['went', 'gone', 'goes'],
  grow: ['grew', 'grown'],
  have: ['has', 'had'],
  hear: ['heard'],
  hide: ['hid', 'hidden'],
  hold: ['held'],
  keep: ['kept'],
  know: ['knew', 'known'],
  lay: ['laid'],
  lead: ['led'],
  leave: ['left'],
  lend: ['lent'],
  lose: ['lost'],
  make: ['made'],
  mean: ['meant'],
  meet: ['met'],
  overcome: ['overcame', 'overcomes', 'overcoming'],
  pay: ['paid'],
  prove: ['proved', 'proven'],
  rise: ['rose', 'risen'],
  run: ['ran', 'running', 'runs'],
  say: ['said'],
  see: ['saw', 'seen'],
  seek: ['sought'],
  sell: ['sold'],
  send: ['sent'],
  shake: ['shook', 'shaken'],
  show: ['showed', 'shown'],
  shrink: ['shrank', 'shrunk'],
  sing: ['sang', 'sung'],
  sink: ['sank', 'sunk'],
  sit: ['sat'],
  sleep: ['slept'],
  slide: ['slid'],
  speak: ['spoke', 'spoken'],
  spend: ['spent'],
  stand: ['stood'],
  steal: ['stole', 'stolen'],
  stick: ['stuck'],
  strike: ['struck', 'stricken'],
  swear: ['swore', 'sworn'],
  sweep: ['swept'],
  swim: ['swam', 'swum'],
  swing: ['swang', 'swung'],
  take: ['took', 'taken'],
  teach: ['taught'],
  tear: ['tore', 'torn'],
  tell: ['told'],
  think: ['thought'],
  throw: ['threw', 'thrown'],
  undergo: ['underwent', 'undergone', 'undergoes', 'undergoing'],
  understand: ['understood'],
  wake: ['woke', 'woken'],
  wear: ['wore', 'worn'],
  weave: ['wove', 'woven'],
  win: ['won'],
  wind: ['wound'],
  withdraw: ['withdrew', 'withdrawn'],
  withstand: ['withstood'],
  write: ['wrote', 'written'],
}

// Reverse lookup only for unambiguous irregular forms (keeps separate bases like "found" clean)
const IRREGULAR_REVERSE_BASES = {
  arose: 'arise',
  arisen: 'arise',
  became: 'become',
  began: 'begin',
  begun: 'begin',
  broke: 'break',
  broken: 'break',
  brought: 'bring',
  built: 'build',
  bought: 'buy',
  caught: 'catch',
  chose: 'choose',
  chosen: 'choose',
  came: 'come',
  dealt: 'deal',
  did: 'do',
  done: 'do',
  drew: 'draw',
  drawn: 'draw',
  drove: 'drive',
  driven: 'drive',
  ate: 'eat',
  eaten: 'eat',
  fell: 'fall',
  fallen: 'fall',
  felt: 'feel',
  fought: 'fight',
  flew: 'fly',
  flown: 'fly',
  forbade: 'forbid',
  forbidden: 'forbid',
  forgot: 'forget',
  forgotten: 'forget',
  forgave: 'forgive',
  forgiven: 'forgive',
  froze: 'freeze',
  frozen: 'freeze',
  got: 'get',
  gotten: 'get',
  gave: 'give',
  given: 'give',
  went: 'go',
  gone: 'go',
  grew: 'grow',
  grown: 'grow',
  heard: 'hear',
  hid: 'hide',
  hidden: 'hide',
  held: 'hold',
  kept: 'keep',
  knew: 'know',
  known: 'know',
  laid: 'lay',
  lost: 'lose',
  made: 'make',
  meant: 'mean',
  met: 'meet',
  overcame: 'overcome',
  paid: 'pay',
  proven: 'prove',
  rose: 'rise',
  risen: 'rise',
  ran: 'run',
  said: 'say',
  saw: 'see',
  seen: 'see',
  sought: 'seek',
  sold: 'sell',
  sent: 'send',
  shook: 'shake',
  shaken: 'shake',
  shown: 'show',
  shrank: 'shrink',
  shrunk: 'shrink',
  sang: 'sing',
  sung: 'sing',
  sank: 'sink',
  sunk: 'sink',
  sat: 'sit',
  slept: 'sleep',
  slid: 'slide',
  spoke: 'speak',
  spoken: 'speak',
  spent: 'spend',
  stood: 'stand',
  stole: 'steal',
  stolen: 'steal',
  stuck: 'stick',
  struck: 'strike',
  stricken: 'strike',
  swore: 'swear',
  sworn: 'swear',
  swept: 'sweep',
  swam: 'swim',
  swum: 'swim',
  swang: 'swing',
  swung: 'swing',
  took: 'take',
  taken: 'take',
  taught: 'teach',
  tore: 'tear',
  torn: 'tear',
  told: 'tell',
  thought: 'think',
  threw: 'throw',
  thrown: 'throw',
  underwent: 'undergo',
  undergone: 'undergo',
  understood: 'understand',
  woke: 'wake',
  woken: 'wake',
  wore: 'wear',
  worn: 'wear',
  wove: 'weave',
  woven: 'weave',
  withdrew: 'withdraw',
  withdrawn: 'withdraw',
  withstood: 'withstand',
  wrote: 'write',
  written: 'write',
}

function escapeRegexLiteral(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function expandWordTokenVariants(rawToken) {
  const token = String(rawToken || '').trim()
  if (!token) return []

  const lower = token.toLowerCase()
  if (!/^[a-z]{3,}$/.test(lower)) {
    return [
      escapeRegexLiteral(token)
        .replace(/['‘’‚‛′`´]/g, "['‘’‚‛′`´]")
        .replace(/[-—–‒―−]/g, '[-—–‒―−]'),
    ]
  }

  const forms = new Set([lower])
  const addRegularInflections = (base) => {
    forms.add(base)
    forms.add(`${base}s`)

    if (/(?:s|sh|ch|x|z|o)$/.test(base)) {
      forms.add(`${base}es`)
    }

    if (/[bcdfghjklmnpqrstvwxyz]y$/.test(base)) {
      const stem = base.slice(0, -1)
      forms.add(`${stem}ies`)
      forms.add(`${stem}ied`)
    }

    if (base.endsWith('ie')) {
      const stem = base.slice(0, -2)
      forms.add(`${stem}ying`)
      forms.add(`${base}d`)
    } else if (base.endsWith('e')) {
      forms.add(`${base}d`)
      forms.add(`${base}ing`)
      if (!/(?:ee|ye|oe)$/.test(base)) {
        const stem = base.slice(0, -1)
        forms.add(`${stem}ed`)
        forms.add(`${stem}ing`)
      }
    } else {
      forms.add(`${base}ed`)
      forms.add(`${base}ing`)
      // Consonant doubling for CVC verbs (e.g. stop -> stopped/stopping, occur -> occurred/occurring)
      if (/^.*[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvz]$/.test(base)) {
        const doubled = base + base.slice(-1)
        forms.add(`${doubled}ed`)
        forms.add(`${doubled}ing`)
      }
    }
  }

  addRegularInflections(lower)

  if (IRREGULAR_BY_BASE[lower]) {
    for (const f of IRREGULAR_BY_BASE[lower]) forms.add(f)
  }

  const canonicalBase = IRREGULAR_REVERSE_BASES[lower]
  if (canonicalBase) {
    addRegularInflections(canonicalBase)
    for (const f of IRREGULAR_BY_BASE[canonicalBase] || []) forms.add(f)
  }

  return [...forms]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegexLiteral)
}

export function buildTargetPattern(target) {
  const cleaned = String(target || '').trim()
  if (!cleaned) return ''

  const tokens = cleaned.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return ''

  return tokens
    .map(tok => {
      const variants = expandWordTokenVariants(tok)
      if (variants.length === 1) return variants[0]
      return `(?:${variants.join('|')})`
    })
    .join('\\s+')
}

export function buildTargetRegex(target, flags = 'gi') {
  const pattern = buildTargetPattern(target)
  if (!pattern) return null
  return new RegExp(`\\b(?:${pattern})\\b`, flags)
}

export function matchesTargetPhrase(candidate, targetOrVariants) {
  const trimmed = String(candidate || '').trim()
  if (!trimmed) return false
  const list = Array.isArray(targetOrVariants) ? targetOrVariants : [targetOrVariants]
  return list.some(item => {
    const pattern = buildTargetPattern(item)
    if (!pattern) return false
    return new RegExp(`^(?:${pattern})$`, 'i').test(trimmed)
  })
}

export function findMissingWords(passage, words) {
  const text = String(passage || '')
  return words.filter(w => {
    const regex = buildTargetRegex(w, 'i')
    return regex ? !regex.test(text) : !text.toLowerCase().includes(String(w).toLowerCase())
  })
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

function isRetryableModelFailure(status, errMsg) {
  if (status === 429 || status === 404) return true
  if (status === 400 || status === 503) {
    return /model|decommission|capacity|overload|not found|unavailable|rate.?limit|tokens/i.test(errMsg)
  }
  return false
}

export async function callOpenAiCompatibleWithFallback(
  messages,
  {
    apiKey,
    provider,
    model,
    baseUrl,
    temperature = 0.3,
    json = true,
    timeoutMs = 45_000,
    modelChain = GROQ_MODEL_CHAIN,
  } = {}
) {
  const resolvedKey = String(apiKey || '').trim()
  if (!resolvedKey) {
    const err = new Error('API key is missing.')
    err.status = 401
    err.code = 'API_KEY_REQUIRED'
    throw err
  }

  const customUrl = normalizeBaseUrl(baseUrl)
  const detected = detectProviderFromKey(resolvedKey)
  const effectiveProvider = customUrl
    ? (PROVIDERS[provider]?.id || 'groq')
    : (detected?.id || PROVIDERS[provider]?.id || 'groq')
  const preset = PROVIDERS[effectiveProvider] || PROVIDERS.groq
  const endpoint = buildChatCompletionsUrl(customUrl || preset.baseUrl)
  const attempts = customUrl
    ? [String(model || '').trim() || preset.defaultModel]
    : getModelAttemptList(effectiveProvider, model, modelChain)

  let lastError = null

  for (let i = 0; i < attempts.length; i++) {
    const candidateModel = attempts[i]
    let useReasoningParam = supportsLowReasoning(effectiveProvider, candidateModel)

    for (let retryNoReasoning = 0; retryNoReasoning < 2; retryNoReasoning++) {
      const body = {
        model: candidateModel,
        temperature,
        messages,
        ...(useReasoningParam ? { reasoning_effort: 'low' } : {}),
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }

      let res
      try {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resolvedKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
            ? AbortSignal.timeout(timeoutMs)
            : undefined,
        })
      } catch (networkErr) {
        if (networkErr?.name === 'TimeoutError' || networkErr?.name === 'AbortError') {
          const err = new Error('LLM request timed out. Please try again or reduce the number of words.')
          err.status = 504
          throw err
        }
        throw networkErr
      }

      if (res.ok) {
        const data = await res.json()
        const content = data.choices?.[0]?.message?.content
        if (content) return stripCodeFences(content)
        lastError = new Error('Empty response received from the language model.')
        lastError.status = 502
        break
      }

      const errBody = await res.json().catch(() => ({}))
      const providerMsg = errBody?.error?.message || JSON.stringify(errBody)

      if (res.status === 400 && useReasoningParam && /reasoning_effort/i.test(providerMsg)) {
        useReasoningParam = false
        continue
      }

      const err = new Error(`LLM API (${res.status}): ${providerMsg}`)
      err.status = (res.status === 401 || res.status === 403)
        ? 401
        : res.status === 429
          ? 429
          : 502
      lastError = err

      if (i < attempts.length - 1 && isRetryableModelFailure(res.status, providerMsg)) {
        break
      }

      throw err
    }
  }

  throw lastError || Object.assign(new Error('All fallback models failed.'), { status: 502 })
}
