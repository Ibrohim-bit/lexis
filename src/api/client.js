/**
 * src/api/client.js — Frontend API client with Vercel/Static Client-Side Fallback
 *
 * Strategy:
 * 1. First attempts local/self-hosted Express backend endpoints (/api/validate, /api/generate).
 * 2. If backend is unavailable (404, 405, SPA HTML rewrite, or Network Error — standard on
 *    static Vercel / GitHub Pages hosting) and the user has a BYOK key in localStorage,
 *    automatically executes the OpenAI-compatible request directly from the browser using
 *    the exact same shared ELS prompts and retry runners.
 */

import {
  PROVIDERS,
  runGenerateWithChat,
  runValidateWithChat,
  stripCodeFences,
} from '../../shared/elsPrompts'

const BASE = '/api'
const CLIENT_TIMEOUT_MS = 45_000

const DEFAULT_PROVIDER_LIST = Object.values(PROVIDERS).map(({ id, label, defaultModel }) => ({
  id,
  label,
  defaultModel,
}))

function buildLlmHeaders(llmConfig) {
  const headers = { 'Content-Type': 'application/json' }
  if (llmConfig?.apiKey?.trim()) headers['X-API-Key'] = llmConfig.apiKey.trim()
  if (llmConfig?.provider) headers['X-LLM-Provider'] = llmConfig.provider
  if (llmConfig?.model?.trim()) headers['X-LLM-Model'] = llmConfig.model.trim()
  return headers
}

function isJsonResponse(res) {
  const contentType = res.headers.get('content-type') || ''
  return contentType.toLowerCase().includes('application/json')
}

function shouldFallbackToClient(res) {
  return res.status === 404 || res.status === 405 || !isJsonResponse(res)
}

async function parseErrorResponse(res, fallback) {
  const data = await res.json().catch(() => ({}))
  const err = new Error(data.error || `${fallback}: ${res.status}`)
  if (data.code) err.code = data.code
  err.status = res.status
  return err
}

async function directLlmChat(messages, { llmConfig, temperature = 0.3, json = true } = {}) {
  const apiKey = llmConfig?.apiKey?.trim()
  if (!apiKey) {
    const err = new Error('API key required. Paste your free Groq API key in settings to generate lessons.')
    err.status = 401
    err.code = 'API_KEY_REQUIRED'
    throw err
  }

  const preset = PROVIDERS[llmConfig?.provider] || PROVIDERS.groq
  const model = llmConfig?.model?.trim() || preset.defaultModel

  const body = {
    model,
    temperature,
    messages,
    ...(json ? { response_format: { type: 'json_object' } } : {}),
  }

  let res
  try {
    res = await fetch(preset.baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(CLIENT_TIMEOUT_MS)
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

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}))
    const providerMsg = errBody?.error?.message || JSON.stringify(errBody)
    const err = new Error(`LLM API (${res.status}): ${providerMsg}`)
    err.status = res.status === 401 || res.status === 403 ? 401 : 502
    throw err
  }

  const data = await res.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) {
    const err = new Error('Empty response received from the language model.')
    err.status = 502
    throw err
  }

  return stripCodeFences(content)
}

export async function fetchServerConfig() {
  try {
    const res = await fetch(`${BASE}/config`)
    if (!res.ok || !isJsonResponse(res)) {
      return { serverKeyConfigured: false, providers: DEFAULT_PROVIDER_LIST }
    }
    return await res.json()
  } catch {
    return { serverKeyConfigured: false, providers: DEFAULT_PROVIDER_LIST }
  }
}

export async function validateWords(words, { uiLang = 'en', llmConfig } = {}) {
  const directRun = () =>
    runValidateWithChat((messages, opts) => directLlmChat(messages, { llmConfig, ...opts }), words, uiLang)

  try {
    const res = await fetch(`${BASE}/validate`, {
      method: 'POST',
      headers: buildLlmHeaders(llmConfig),
      body: JSON.stringify({ words, uiLang }),
    })

    if (shouldFallbackToClient(res)) {
      return await directRun()
    }
    if (!res.ok) throw await parseErrorResponse(res, 'Validate error')
    return await res.json()
  } catch (err) {
    if (err instanceof TypeError) {
      return await directRun()
    }
    throw err
  }
}

export async function generateLesson(words, { targetLang = 'ru', llmConfig } = {}) {
  const directRun = () =>
    runGenerateWithChat((messages, opts) => directLlmChat(messages, { llmConfig, ...opts }), words, targetLang)

  try {
    const res = await fetch(`${BASE}/generate`, {
      method: 'POST',
      headers: buildLlmHeaders(llmConfig),
      body: JSON.stringify({ words, targetLang }),
    })

    if (shouldFallbackToClient(res)) {
      return await directRun()
    }
    if (!res.ok) throw await parseErrorResponse(res, 'Generate error')
    return await res.json()
  } catch (err) {
    if (err instanceof TypeError) {
      return await directRun()
    }
    throw err
  }
}
