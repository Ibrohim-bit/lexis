/**
 * server/index.js — Express backend
 *
 * Runs on port 3001. Vite dev server proxies /api/* here.
 * Supports both server-side .env keys and user-supplied BYOK headers.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import { hasServerKey, PROVIDERS } from './groqClient.js'
import { generateRoute } from './routes/generate.js'
import { validateRoute } from './routes/validate.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '..', 'dist')
const distIndex = path.join(distDir, 'index.html')

const app = express()
const PORT = process.env.PORT || 3001

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:4173'] }))
app.use(express.json({ limit: '256kb' }))

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/api/config', (_req, res) => {
  res.json({
    serverKeyConfigured: hasServerKey(),
    providers: Object.values(PROVIDERS).map(({ id, label, baseUrl, defaultModel, models }) => ({
      id,
      label,
      baseUrl,
      defaultModel,
      ...(models ? { models } : {}),
    })),
  })
})

app.post('/api/validate', validateRoute)
app.post('/api/generate', generateRoute)
app.get('/api/health', (_req, res) => res.json({ ok: true }))

// ── Optional static serving when built (for single-command self-hosting) ──────
if (fs.existsSync(distIndex)) {
  app.use(express.static(distDir))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next()
    res.sendFile(distIndex)
  })
}

// ── Error handler (4 args required by Express) ────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('[server error]', err.message || err)
  const status = err.status || 500
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(err.code ? { code: err.code } : {}),
  })
})

app.listen(PORT, () => {
  const keyStatus = hasServerKey() ? 'server .env key active' : 'BYOK / offline mock mode'
  console.log(`✓ Lexis backend running on http://localhost:${PORT} (${keyStatus})`)
})
