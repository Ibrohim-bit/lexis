/**
 * server/groqClient.js — shared OpenAI-compatible LLM client (Groq by default)
 */

import { PROVIDERS, stripCodeFences, parseJsonResponse } from '../shared/elsPrompts.js'

export { PROVIDERS, parseJsonResponse }

const REQUEST_TIMEOUT_MS = 45_000

export function getServerApiKey() {
  return (process.env.LLM_API_KEY || process.env.GROQ_API_KEY || '').trim()
}

export function hasServerKey() {
  return Boolean(getServerApiKey())
}

export function resolveLlmConfig(req) {
  const headerKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : ''
  const headerProvider = typeof req.headers['x-llm-provider'] === 'string' ? req.headers['x-llm-provider'].trim().toLowerCase() : ''
  const headerModel = typeof req.headers['x-llm-model'] === 'string' ? req.headers['x-llm-model'].trim() : ''

  const serverKey = getServerApiKey()
  const apiKey = headerKey || serverKey

  const preset = PROVIDERS[headerProvider] || PROVIDERS.groq
  const baseUrl = (!headerKey && process.env.LLM_BASE_URL)
    ? process.env.LLM_BASE_URL.trim()
    : preset.baseUrl

  const model = headerModel || (!headerKey && process.env.LLM_MODEL ? process.env.LLM_MODEL.trim() : preset.defaultModel)

  return {
    apiKey,
    baseUrl,
    model,
    provider: preset.id,
  }
}

export async function llmChat(
  messages,
  { temperature = 0.3, json = true, apiKey, baseUrl, model } = {}
) {
  const resolvedKey = (apiKey || getServerApiKey()).trim()
  if (!resolvedKey) {
    const err = new Error('API key is missing. Add your API key in settings or configure GROQ_API_KEY in .env.')
    err.status = 401
    err.code = 'API_KEY_REQUIRED'
    throw err
  }

  const endpoint = baseUrl || process.env.LLM_BASE_URL || PROVIDERS.groq.baseUrl
  const modelName = model || process.env.LLM_MODEL || PROVIDERS.groq.defaultModel

  const body = {
    model: modelName,
    temperature,
    messages,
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
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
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
