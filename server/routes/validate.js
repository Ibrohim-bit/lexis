/**
 * server/routes/validate.js
 *
 * POST /api/validate
 * Body: { words: string[], uiLang?: 'en' | 'ru' }
 */

import { runValidateWithChat } from '../../shared/elsPrompts.js'
import { llmChat, resolveLlmConfig } from '../groqClient.js'

export async function validateRoute(req, res, next) {
  try {
    const { words, uiLang = 'en' } = req.body
    if (!Array.isArray(words) || words.length === 0) {
      return res.status(400).json({ error: 'words must be a non-empty array' })
    }

    const llmConfig = resolveLlmConfig(req)
    const result = await runValidateWithChat(
      (messages, opts) => llmChat(messages, { ...llmConfig, ...opts }),
      words,
      uiLang
    )
    res.json(result)
  } catch (err) {
    next(err)
  }
}
