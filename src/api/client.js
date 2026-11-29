/**
 * src/api/client.js — Hybrid AI client (Built-in Free AI via /api/generate + Unlimited Client BYOK)
 *
 * Strategy:
 * 1. If the user has their own BYOK key in localStorage -> calls run directly from the browser
 *    (unlimited) using auto-detected provider (Groq/OpenRouter/Gemini/OpenAI), reasoning_effort: 'low',
 *    and automatic 429 fallback across ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'].
 * 2. Without a personal BYOK key -> validates via /api/validate when local Express is available
 *    (skipping extra roundtrip on serverless deployments) and calls /api/generate (Built-in Free AI).
 */

import {
  GROQ_MODEL_CHAIN,
  PROVIDERS,
  buildModelsListUrl,
  callOpenAiCompatibleWithFallback,
  detectProviderFromKey,
  normalizeBaseUrl,
  runGenerateWithChat,
  runValidateWithChat,
} from '../../shared/elsPrompts'

const BASE = '/api'
const CLIENT_TIMEOUT_MS = 45_000
const VERIFY_TIMEOUT_MS = 15_000

const DEFAULT_PROVIDER_LIST = Object.values(PROVIDERS).map(({ id, label, baseUrl, defaultModel, models }) => ({
  id,
  label,
  baseUrl,
  defaultModel,
  ...(models ? { models } : {}),
}))

let lastFreeRemaining = null

export function getLastFreeRemaining() {
  return lastFreeRemaining
}

function isJsonResponse(res) {
  const contentType = res.headers.get('content-type') || ''
  return contentType.toLowerCase().includes('application/json')
}

function updateRemainingFromResponse(res) {
  const rawHeader = res.headers.get('x-free-remaining')
  if (rawHeader !== null && rawHeader !== '') {
    const parsed = Number.parseInt(rawHeader, 10)
    if (!Number.isNaN(parsed)) {
      lastFreeRemaining = Math.max(0, parsed)
    }
  }
}

async function parseErrorResponse(res, fallback) {
  const contentJson = isJsonResponse(res)
  const data = contentJson ? await res.json().catch(() => ({})) : {}
  if (typeof data.remaining === 'number') {
    lastFreeRemaining = Math.max(0, data.remaining)
  }

  if (res.status === 429 || data.code === 'FREE_QUOTA_EXCEEDED') {
    lastFreeRemaining = 0
    const err = new Error(
      data.error ||
        'Daily free guest quota (5/day) reached. Add your own free Groq API key for unlimited lessons.'
    )
    err.code = data.code || 'FREE_QUOTA_EXCEEDED'
    err.status = 429
    return err
  }

  if (res.status === 503 || data.code === 'NO_SERVER_KEY') {
    const err = new Error(
      data.error ||
        'Built-in server AI is unavailable here. Add your own free Groq API key to generate lessons.'
    )
    err.code = data.code || 'NO_SERVER_KEY'
    err.status = 503
    return err
  }

  if (!contentJson && (res.status === 404 || res.status === 405 || res.status >= 500)) {
    const err = new Error(
      'Built-in free AI server is unavailable here. Add your own free Groq API key to generate lessons.'
    )
    err.code = 'NO_SERVER_KEY'
    err.status = 503
    return err
  }

  const err = new Error(data.error || `${fallback}: ${res.status}`)
  if (data.code) err.code = data.code
  err.status = res.status
  return err
}

export async function directLlmChat(messages, { llmConfig, temperature = 0.3, json = true } = {}) {
  return callOpenAiCompatibleWithFallback(messages, {
    apiKey: llmConfig?.apiKey,
    provider: llmConfig?.provider,
    model: llmConfig?.model,
    baseUrl: llmConfig?.baseUrl,
    temperature,
    json,
    timeoutMs: CLIENT_TIMEOUT_MS,
    modelChain: GROQ_MODEL_CHAIN,
  })
}

/**
 * Verifies a personal API key by calling GET /models on the auto-detected provider.
 */
export async function verifyApiKeyConnection({ apiKey, provider, model, baseUrl } = {}) {
  const trimmedKey = String(apiKey || '').trim()
  if (!trimmedKey) {
    const err = new Error('Enter an API key first to verify.')
    err.status = 400
    throw err
  }

  const customUrl = normalizeBaseUrl(baseUrl)
  const detected = detectProviderFromKey(trimmedKey)
  const preset = customUrl
    ? (PROVIDERS[provider] || detected || PROVIDERS.groq)
    : (detected || PROVIDERS[provider] || PROVIDERS.groq)

  const resolvedBaseUrl = customUrl || preset.baseUrl
  const resolvedModel = String(model || '').trim() || preset.defaultModel
  const modelsUrl = buildModelsListUrl(resolvedBaseUrl)

  let res
  try {
    res = await fetch(modelsUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
      },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(VERIFY_TIMEOUT_MS)
        : undefined,
    })
  } catch (networkErr) {
    if (networkErr?.name === 'TimeoutError' || networkErr?.name === 'AbortError') {
      const err = new Error('Key verification timed out. Please try again.')
      err.status = 504
      throw err
    }
    throw networkErr
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const providerMsg = errBody?.error?.message || `HTTP ${res.status}`
    const err = new Error(`Verification failed (${res.status}): ${providerMsg}`)
    err.status = res.status === 401 || res.status === 403 ? 401 : res.status
    throw err
  }

  return {
    ok: true,
    provider: preset.id,
    providerLabel: preset.label,
    model: resolvedModel,
    baseUrl: customUrl,
  }
}

export async function fetchServerConfig() {
  try {
    const res = await fetch(`${BASE}/config`)
    if (res.ok && isJsonResponse(res)) {
      const cfg = await res.json()
      if (typeof cfg.remaining === 'number') {
        lastFreeRemaining = cfg.remaining
      }
      return cfg
    }
  } catch {
    // Fall through to Vercel /api/generate GET capability check
  }

  try {
    const genRes = await fetch(`${BASE}/generate`, { method: 'GET' })
    if (genRes.ok && isJsonResponse(genRes)) {
      const cfg = await genRes.json()
      if (typeof cfg.remaining === 'number') {
        lastFreeRemaining = cfg.remaining
      }
      return {
        serverKeyConfigured: Boolean(cfg.serverKeyConfigured),
        freeLimit: cfg.freeLimit || 5,
        remaining: cfg.remaining,
        providers: DEFAULT_PROVIDER_LIST,
      }
    }
  } catch {
    // Static-only hosting with no backend
  }

  return { serverKeyConfigured: false, freeLimit: 5, providers: DEFAULT_PROVIDER_LIST }
}

export async function validateWords(words, { uiLang = 'en', llmConfig } = {}) {
  const hasBrowserKey = Boolean(llmConfig?.apiKey?.trim())
  if (hasBrowserKey) {
    return runValidateWithChat(
      (messages, opts) => directLlmChat(messages, { llmConfig, ...opts }),
      words,
      uiLang
    )
  }

  try {
    const res = await fetch(`${BASE}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words, uiLang }),
    })

    // On Vercel serverless-only deployments, /api/validate is absent (404 / HTML rewrite / empty proxy 500):
    // local input validation already ran, so let /api/generate run Built-in Free AI cleanly.
    if (!isJsonResponse(res) || res.status === 404 || res.status === 405) {
      return { ok: true, issues: [] }
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      if (res.status === 503 || data.code === 'NO_SERVER_KEY') {
        return { ok: true, issues: [] }
      }
      throw await parseErrorResponse(res, 'Validate error')
    }
    return await res.json()
  } catch (err) {
    if (err instanceof TypeError) {
      return { ok: true, issues: [] }
    }
    throw err
  }
}

export async function generateLesson(words, { targetLang = 'ru', llmConfig } = {}) {
  const hasBrowserKey = Boolean(llmConfig?.apiKey?.trim())
  if (hasBrowserKey) {
    return runGenerateWithChat(
      (messages, opts) => directLlmChat(messages, { llmConfig, ...opts }),
      words,
      targetLang
    )
  }

  let res
  try {
    res = await fetch(`${BASE}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words, targetLang }),
    })
  } catch (err) {
    if (err instanceof TypeError) {
      const noServerErr = new Error(
        'Built-in free AI server is unreachable. Add your own free Groq API key for direct browser generation.'
      )
      noServerErr.code = 'NO_SERVER_KEY'
      noServerErr.status = 503
      throw noServerErr
    }
    throw err
  }

  updateRemainingFromResponse(res)
  if (!res.ok) throw await parseErrorResponse(res, 'Generate error')
  return await res.json()
}
