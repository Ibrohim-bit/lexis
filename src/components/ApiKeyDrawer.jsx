import { useState } from 'react'
import {
  GROQ_MODEL_CHAIN,
  PROVIDERS,
  detectProviderFromKey,
} from '../../shared/elsPrompts'
import { verifyApiKeyConnection } from '../api/client'
import { TopDrawer } from './TopDrawer'

const DEFAULT_PROVIDERS = Object.values(PROVIDERS).map(({ id, label, baseUrl, defaultModel, models }) => ({
  id,
  label,
  baseUrl,
  defaultModel,
  ...(models ? { models } : {}),
}))

function ApiKeyFormBody({
  t,
  onClose,
  llmConfig,
  onSaveConfig,
  providerList,
}) {
  const initialDetected = detectProviderFromKey(llmConfig.apiKey)
  const [provider, setProvider] = useState(initialDetected?.id || llmConfig.provider || 'groq')
  const [apiKey, setApiKey] = useState(llmConfig.apiKey || '')
  const [model, setModel] = useState(llmConfig.model || '')
  const [baseUrl, setBaseUrl] = useState(llmConfig.baseUrl || '')
  const [showKey, setShowKey] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(llmConfig.model?.trim() || llmConfig.baseUrl?.trim())
  )
  const [verifyState, setVerifyState] = useState({ status: 'idle', message: '' })

  const detectedByPrefix = detectProviderFromKey(apiKey)
  const activePreset =
    providerList.find(p => p.id === (detectedByPrefix?.id || provider)) ||
    PROVIDERS[detectedByPrefix?.id || provider] ||
    providerList[0]
  const effectiveModelPreview = model.trim() || activePreset.defaultModel

  const handleKeyInputChange = (nextKey) => {
    setApiKey(nextKey)
    setVerifyState({ status: 'idle', message: '' })

    const detected = detectProviderFromKey(nextKey)
    if (detected && detected.id !== provider) {
      setProvider(detected.id)
      // Reset previous provider-specific override when pasting a key from a new provider
      setModel('')
      setBaseUrl('')
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const trimmedKey = apiKey.trim()
    const detected = detectProviderFromKey(trimmedKey)
    const finalProvider = baseUrl.trim() ? provider : (detected?.id || provider)
    const finalPreset = providerList.find(p => p.id === finalProvider) || PROVIDERS[finalProvider] || PROVIDERS.groq

    onSaveConfig({
      provider: finalProvider,
      apiKey: trimmedKey,
      model: model.trim() || finalPreset.defaultModel,
      baseUrl: baseUrl.trim(),
    })
    onClose()
  }

  const handleClear = () => {
    setApiKey('')
    setProvider('groq')
    setModel('')
    setBaseUrl('')
    setVerifyState({ status: 'idle', message: '' })
    onSaveConfig({ provider: 'groq', apiKey: '', model: '', baseUrl: '' })
    onClose()
  }

  const handleVerifyKey = async () => {
    const trimmedKey = apiKey.trim()
    if (!trimmedKey) {
      setVerifyState({ status: 'error', message: t.apiModalVerifyNeedKey })
      return
    }
    setVerifyState({ status: 'testing', message: t.apiModalVerifying })
    try {
      const detected = detectProviderFromKey(trimmedKey)
      const targetProvider = baseUrl.trim() ? provider : (detected?.id || provider)
      const result = await verifyApiKeyConnection({
        apiKey: trimmedKey,
        provider: targetProvider,
        model: model.trim(),
        baseUrl: baseUrl.trim(),
      })

      setProvider(result.provider)
      const resolvedModel = model.trim() || result.model
      onSaveConfig({
        provider: result.provider,
        apiKey: trimmedKey,
        model: resolvedModel,
        baseUrl: result.baseUrl || '',
      })
      setVerifyState({
        status: 'ok',
        message: t.apiModalDetectedBadge(result.providerLabel, resolvedModel),
      })
    } catch (err) {
      setVerifyState({ status: 'error', message: err.message || 'Verification failed' })
    }
  }

  return (
    <div className="modal-form">
      <div className="modal-info-banner">
        <span className="status-dot online" />
        <span>{t.apiModalServerNote}</span>
      </div>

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
        <label className="form-field">
          <span className="form-label">{t.apiModalKeyLabel}</span>
          <div className="input-with-toggle">
            <input
              type={showKey ? 'text' : 'password'}
              className="form-input"
              value={apiKey}
              onChange={e => handleKeyInputChange(e.target.value)}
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
          <div className="api-prefix-hint-row">
            {detectedByPrefix ? (
              <span className="cefr-tag lvl-b">
                {t.apiModalAutoDetectHint(detectedByPrefix.label, effectiveModelPreview)}
              </span>
            ) : (
              <span className="api-prefix-muted">{t.apiModalUnknownPrefixHint}</span>
            )}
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
              className={`api-verify-status ${verifyState.status === 'ok' ? 'ok badge' : verifyState.status === 'error' ? 'err' : ''}`}
            >
              {verifyState.message}
            </span>
          )}
        </div>

        <div className="api-advanced-wrap">
          <button
            type="button"
            className="api-advanced-toggle"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen(v => !v)}
          >
            <span>{advancedOpen ? '▾' : '▸'} {t.apiModalAdvancedToggle}</span>
            <span className="api-advanced-summary">{activePreset.label} · {effectiveModelPreview}</span>
          </button>

          {advancedOpen && (
            <div className="api-advanced-panel anim-blur-fade">
              <div className="api-presets-block">
                <span className="form-label">{t.apiModalPresetsLabel}</span>
                <div className="api-presets-row">
                  {GROQ_MODEL_CHAIN.map(presetModel => {
                    const isPicked = (model.trim() || (activePreset.id === 'groq' ? activePreset.defaultModel : '')) === presetModel
                    return (
                      <button
                        key={presetModel}
                        type="button"
                        className={`pill-option xs ${isPicked ? 'active' : ''}`}
                        onClick={() => {
                          if (!detectedByPrefix) setProvider('groq')
                          setModel(presetModel)
                          setVerifyState({ status: 'idle', message: '' })
                        }}
                      >
                        {presetModel}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="api-form-grid">
                <label className="form-field">
                  <span className="form-label">{t.apiModalModelLabel}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={model}
                    onChange={e => {
                      setModel(e.target.value)
                      setVerifyState({ status: 'idle', message: '' })
                    }}
                    placeholder={activePreset.defaultModel}
                    autoComplete="off"
                    spellCheck="false"
                  />
                </label>

                <label className="form-field">
                  <span className="form-label">{t.apiModalBaseUrlLabel}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={baseUrl}
                    onChange={e => {
                      setBaseUrl(e.target.value)
                      setVerifyState({ status: 'idle', message: '' })
                    }}
                    placeholder={activePreset.baseUrl || t.apiModalBaseUrlPlaceholder}
                    autoComplete="off"
                    spellCheck="false"
                  />
                </label>
              </div>
            </div>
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
  )
}

export function ApiKeyDrawer({
  t,
  isOpen,
  onClose,
  llmConfig,
  onSaveConfig,
  providers,
  zOffset = 1,
}) {
  const [prevOpen, setPrevOpen] = useState(isOpen)
  const [openNonce, setOpenNonce] = useState(0)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setOpenNonce(n => n + 1)
    }
  }

  const providerList = providers?.length ? providers : DEFAULT_PROVIDERS

  return (
    <TopDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={t.apiModalTitle}
      subtitle={t.apiModalDesc}
      closeLabel={t.topDrawerCloseHint}
      zOffset={zOffset}
    >
      <ApiKeyFormBody
        key={openNonce}
        t={t}
        onClose={onClose}
        llmConfig={llmConfig}
        onSaveConfig={onSaveConfig}
        providerList={providerList}
      />
    </TopDrawer>
  )
}
