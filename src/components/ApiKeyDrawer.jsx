import { useState } from 'react'
import { validateWords } from '../api/client'
import { TopDrawer } from './TopDrawer'

const DEFAULT_PROVIDERS = [
  { id: 'groq', label: 'Groq (Free Tier · Recommended)', defaultModel: 'qwen/qwen3.8-27b' },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'qwen/qwen-2.5-72b-instruct' },
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4o-mini' },
]

export function ApiKeyDrawer({
  t,
  uiLang,
  isOpen,
  onClose,
  llmConfig,
  onSaveConfig,
  serverKeyConfigured,
  providers,
  zOffset = 1,
}) {
  const [provider, setProvider] = useState(llmConfig.provider || 'groq')
  const [apiKey, setApiKey] = useState(llmConfig.apiKey || '')
  const [model, setModel] = useState(llmConfig.model || '')
  const [showKey, setShowKey] = useState(false)
  const [verifyState, setVerifyState] = useState({ status: 'idle', message: '' })

  const providerList = providers?.length ? providers : DEFAULT_PROVIDERS
  const selectedPreset = providerList.find(p => p.id === provider) || providerList[0]

  const handleSubmit = (e) => {
    e.preventDefault()
    onSaveConfig({
      provider,
      apiKey: apiKey.trim(),
      model: model.trim(),
    })
    onClose()
  }

  const handleClear = () => {
    setApiKey('')
    setModel('')
    setVerifyState({ status: 'idle', message: '' })
    onSaveConfig({ provider: 'groq', apiKey: '', model: '' })
    onClose()
  }

  const handleVerifyKey = async () => {
    const trimmedKey = apiKey.trim()
    if (!trimmedKey && !serverKeyConfigured) {
      setVerifyState({ status: 'error', message: t.apiModalVerifyNeedKey })
      return
    }
    setVerifyState({ status: 'testing', message: t.apiModalVerifying })
    try {
      await validateWords(['example'], {
        uiLang,
        llmConfig: {
          provider,
          apiKey: trimmedKey,
          model: model.trim(),
        },
      })
      setVerifyState({ status: 'ok', message: t.apiModalVerifyOk })
    } catch (err) {
      setVerifyState({ status: 'error', message: err.message || 'Verification failed' })
    }
  }

  return (
    <TopDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={t.apiModalTitle}
      subtitle={t.apiModalDesc}
      closeLabel={t.topDrawerCloseHint}
      zOffset={zOffset}
    >
      <div className="modal-form">
        {serverKeyConfigured && (
          <div className="modal-info-banner">
            <span className="status-dot online" />
            <span>{t.apiModalServerNote}</span>
          </div>
        )}

        <div className="api-guide-box">
          <div className="api-guide-title">{t.apiModalGuideTitle}</div>
          <ol className="api-guide-steps">
            <li>
              <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">
                {t.apiModalStep1} ↗
              </a>
            </li>
            <li>{t.apiModalStep2}</li>
            <li>{t.apiModalStep3}</li>
          </ol>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="api-form-grid">
            <label className="form-field">
              <span className="form-label">{t.apiModalProvider}</span>
              <select
                className="form-input"
                value={provider}
                onChange={e => {
                  setProvider(e.target.value)
                  setVerifyState({ status: 'idle', message: '' })
                }}
              >
                {providerList.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.defaultModel})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">{t.apiModalModelLabel}</span>
              <input
                type="text"
                className="form-input"
                value={model}
                onChange={e => setModel(e.target.value)}
                placeholder={selectedPreset.defaultModel}
                autoComplete="off"
                spellCheck="false"
              />
            </label>
          </div>

          <label className="form-field">
            <span className="form-label">{t.apiModalKeyLabel}</span>
            <div className="input-with-toggle">
              <input
                type={showKey ? 'text' : 'password'}
                className="form-input"
                value={apiKey}
                onChange={e => {
                  setApiKey(e.target.value)
                  setVerifyState({ status: 'idle', message: '' })
                }}
                placeholder={t.apiModalKeyPlaceholder}
                autoComplete="off"
                spellCheck="false"
              />
              <button
                type="button"
                className="btn-inline-toggle"
                onClick={() => setShowKey(s => !s)}
              >
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <div className="api-verify-row">
            <button
              type="button"
              className="btn-ghost btn-xs"
              onClick={handleVerifyKey}
              disabled={verifyState.status === 'testing'}
            >
              {verifyState.status === 'testing' ? t.apiModalVerifying : t.apiModalVerifyBtn}
            </button>
            {verifyState.message && (
              <span
                className={`api-verify-status ${verifyState.status === 'ok' ? 'ok' : verifyState.status === 'error' ? 'err' : ''}`}
              >
                {verifyState.message}
              </span>
            )}
          </div>

          <div className="modal-actions">
            {llmConfig.apiKey && (
              <button type="button" className="btn-ghost danger" onClick={handleClear}>
                {t.apiModalClearBtn}
              </button>
            )}
            <div className="modal-actions-right">
              <button type="button" className="btn-ghost" onClick={onClose}>
                {t.apiModalCloseBtn}
              </button>
              <button type="submit" className="btn-primary">
                {t.apiModalSaveBtn}
              </button>
            </div>
          </div>
        </form>
      </div>
    </TopDrawer>
  )
}
