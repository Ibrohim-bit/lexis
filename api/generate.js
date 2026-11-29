/**
 * api/generate.js — Vercel Serverless Function for Built-in Free AI (Guest Mode)
 *
 * - Reads server key from process.env.GROQ_API_KEY (or LLM_API_KEY / OPENROUTER_API_KEY).
 * - Enforces an in-memory 5 generations/day limit per client IP and exposes X-Free-Remaining.
 * - Uses shared ELS prompts and automatically falls back from openai/gpt-oss-120b to openai/gpt-oss-20b.
 * - Returns HTTP 503 with code "NO_SERVER_KEY" when no server key is configured.
 */

import {
  FREE_MODEL_CHAIN,
  PROVIDERS,
  callOpenAiCompatibleWithFallback,
  detectProviderFromKey,
  runGenerateWithChat,
} from '../shared/elsPrompts.js'

const FREE_DAILY_LIMIT = 5
const SERVER_TIMEOUT_MS = 45_000
const ipDailyUsage = new Map()

function getTodayUtcKey() {
  return new Date().toISOString().slice(0, 10)
}

function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for']
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).trim() || 'unknown'
  }
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim() || 'unknown'
  }
  const realIp = req.headers?.['x-real-ip']
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim()
  }
  return String(req.socket?.remoteAddress || 'unknown').trim() || 'unknown'
}

function getRemainingForIp(ip, dateKey) {
  const rec = ipDailyUsage.get(ip)
  if (!rec || rec.dateKey !== dateKey) return FREE_DAILY_LIMIT
  return Math.max(0, FREE_DAILY_LIMIT - rec.count)
}

function incrementUsageForIp(ip, dateKey) {
  if (ipDailyUsage.size > 1500) {
    for (const [k, v] of ipDailyUsage.entries()) {
      if (v.dateKey !== dateKey) ipDailyUsage.delete(k)
    }
  }
  const rec = ipDailyUsage.get(ip)
  const nextCount = rec && rec.dateKey === dateKey ? rec.count + 1 : 1
  ipDailyUsage.set(ip, { dateKey, count: nextCount })
  return Math.max(0, FREE_DAILY_LIMIT - nextCount)
}

function resolveServerLlmCredentials() {
  const groqKey = String(process.env.GROQ_API_KEY || '').trim()
  const genericKey = String(process.env.LLM_API_KEY || '').trim()
  const openrouterKey = String(process.env.OPENROUTER_API_KEY || '').trim()

  const apiKey = groqKey || genericKey || openrouterKey
  if (!apiKey) return null

  const detected = detectProviderFromKey(apiKey)
  const defaultProvider = groqKey
    ? PROVIDERS.groq.id
    : openrouterKey && !genericKey
      ? PROVIDERS.openrouter.id
      : PROVIDERS.groq.id

  return {
    apiKey,
    provider: detected?.id || defaultProvider,
  }
}

function parseRequestBody(req) {
  if (!req.body) return {}
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body)
    } catch {
      return {}
    }
  }
  return req.body
}

export default async function handler(req, res) {
  const creds = resolveServerLlmCredentials()
  const dateKey = getTodayUtcKey()
  const clientIp = getClientIp(req)
  const currentRemaining = getRemainingForIp(clientIp, dateKey)

  if (req.method === 'GET') {
    res.setHeader('X-Free-Remaining', String(currentRemaining))
    return res.status(200).json({
      serverKeyConfigured: Boolean(creds),
      freeLimit: FREE_DAILY_LIMIT,
      remaining: currentRemaining,
    })
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (!creds) {
    return res.status(503).json({
      error: 'Built-in free AI server key is not configured. Add your own free Groq API key to generate lessons.',
      code: 'NO_SERVER_KEY',
    })
  }

  if (currentRemaining <= 0) {
    res.setHeader('X-Free-Remaining', '0')
    return res.status(429).json({
      error: 'Daily free guest quota (5/day) reached. Add your own free Groq API key for unlimited lessons.',
      code: 'FREE_QUOTA_EXCEEDED',
      remaining: 0,
    })
  }

  const body = parseRequestBody(req)
  const { words, targetLang = 'ru' } = body

  if (!Array.isArray(words) || words.length === 0) {
    return res.status(400).json({ error: 'words must be a non-empty array' })
  }

  try {
    const lesson = await runGenerateWithChat(
      (messages, opts) =>
        callOpenAiCompatibleWithFallback(messages, {
          apiKey: creds.apiKey,
          provider: creds.provider,
          temperature: opts?.temperature ?? 0.25,
          json: opts?.json ?? true,
          timeoutMs: SERVER_TIMEOUT_MS,
          modelChain: FREE_MODEL_CHAIN,
        }),
      words,
      targetLang
    )

    const nextRemaining = incrementUsageForIp(clientIp, dateKey)
    res.setHeader('X-Free-Remaining', String(nextRemaining))
    return res.status(200).json(lesson)
  } catch (err) {
    const status = err.status || 502
    res.setHeader('X-Free-Remaining', String(currentRemaining))
    return res.status(status).json({
      error: err.message || 'Lesson generation failed',
      ...(err.code ? { code: err.code } : {}),
    })
  }
}
