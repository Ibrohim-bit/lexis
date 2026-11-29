/**
 * server/groqClient.js — shared OpenAI-compatible LLM client (Groq by default)
 */

import {
  GROQ_MODEL_CHAIN,
  PROVIDERS,
  callOpenAiCompatibleWithFallback,
  detectProviderFromKey,
  normalizeBaseUrl,
  parseJsonResponse,
} from '../shared/elsPrompts.js'

export { PROVIDERS, parseJsonResponse }

const REQUEST_TIMEOUT_MS = 45_000

export function getServerApiKey() {
  return (
    process.env.GROQ_API_KEY ||
    process.env.LLM_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    ''
  ).trim()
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

  const detected = detectProviderFromKey(apiKey)
  const fallbackOpenRouter = !headerKey && !process.env.GROQ_API_KEY && !process.env.LLM_API_KEY && process.env.OPENROUTER_API_KEY
    ? PROVIDERS.openrouter
    : null
  const preset = detected || PROVIDERS[headerProvider] || fallbackOpenRouter || PROVIDERS.groq

  const baseUrl = (!headerKey && process.env.LLM_BASE_URL)
    ? normalizeBaseUrl(process.env.LLM_BASE_URL)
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
  { temperature = 0.3, json = true, apiKey, provider, baseUrl, model } = {}
) {
  const resolvedKey = (apiKey || getServerApiKey()).trim()
  if (!resolvedKey) {
    const err = new Error('Built-in server AI is not configured. Add your free Groq API key or set GROQ_API_KEY in .env.')
    err.status = 503
    err.code = 'NO_SERVER_KEY'
    throw err
  }

  return callOpenAiCompatibleWithFallback(messages, {
    apiKey: resolvedKey,
    provider,
    baseUrl: baseUrl || process.env.LLM_BASE_URL || '',
    model: model || process.env.LLM_MODEL || '',
    temperature,
    json,
    timeoutMs: REQUEST_TIMEOUT_MS,
    modelChain: GROQ_MODEL_CHAIN,
  })
}
