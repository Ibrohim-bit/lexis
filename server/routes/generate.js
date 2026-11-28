/**
 * server/routes/generate.js
 *
 * POST /api/generate
 * Body: { words: string[], targetLang?: string }
 */

import { runGenerateWithChat } from '../../shared/elsPrompts.js'
import { llmChat, resolveLlmConfig } from '../groqClient.js'

export async function generateRoute(req, res, next) {
  try {
    const { words, targetLang = 'ru' } = req.body
    if (!Array.isArray(words) || words.length === 0) {
      return res.status(400).json({ error: 'words must be a non-empty array' })
    }

    const llmConfig = resolveLlmConfig(req)
    const lesson = await runGenerateWithChat(
      (messages, opts) => llmChat(messages, { ...llmConfig, ...opts }),
      words,
      targetLang
    )
    res.json(lesson)
  } catch (err) {
    next(err)
  }
}
