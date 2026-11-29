import { useEffect, useMemo, useRef, useState } from 'react'
import { PROVIDERS, detectProviderFromKey } from '../../shared/elsPrompts'
import { CEFR_WORD_BANK, OFFLINE_MOCK_PACKS } from '../data/cefrPacks'
import { TARGET_LANGUAGES } from '../i18n/translations'
import { TopDrawer } from './TopDrawer'
import { BottomDrawer } from './BottomDrawer'

const BANK_LEVEL_MAP = new Map(CEFR_WORD_BANK.map(item => [item.word.toLowerCase(), item.level]))

function levelClass(level) {
  if (level === 'A1' || level === 'A2') return 'lvl-a'
  if (level === 'B1' || level === 'B2') return 'lvl-b'
  if (level === 'C1' || level === 'C2') return 'lvl-c'
  return 'lvl-custom'
}

export function NewSessionDrawer({
  t,
  isOpen,
  isApiDrawerOpen = false,
  onClose,
  uiLang,
  targetLang,
  onChangeTargetLang,
  activeTab,
  onChangeTab,
  selectedPackId,
  onSelectPack,
  onStartOfflinePack,
  inputText,
  onChangeInputText,
  wordsList,
  hasInvalidChars,
  validationIssues,
  onRemoveInvalidWords,
  error,
  errorCode,
  onStartCustom,
  hasBrowserKey,
  llmConfig,
  freeRemaining,
  isKeyBannerHidden = false,
  onDismissKeyBanner,
  onOpenApiDrawer,
  textareaRef,
}) {
  const [bankFilter, setBankFilter] = useState('all')
  const [gridHeight, setGridHeight] = useState(null)
  const [cachedBottom, setCachedBottom] = useState(null)
  const [prevSnapSig, setPrevSnapSig] = useState('')
  const gridContentRef = useRef(null)

  const selectedPack = useMemo(
    () => OFFLINE_MOCK_PACKS.find(p => p.id === selectedPackId) || null,
    [selectedPackId]
  )

  const selectedWordSet = useMemo(
    () => new Set(wordsList.map(w => w.toLowerCase())),
    [wordsList]
  )

  const filteredBank = useMemo(() => {
    if (bankFilter === 'all') return CEFR_WORD_BANK
    return CEFR_WORD_BANK.filter(item => item.tier === bankFilter)
  }, [bankFilter])

  // Smooth height animation when switching between Offline Packs and Custom Words with AI
  useEffect(() => {
    if (!isOpen) return undefined
    const el = gridContentRef.current
    if (!el) return undefined

    const updateHeight = () => {
      setGridHeight(el.scrollHeight)
    }

    updateHeight()
    if (typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(() => {
      updateHeight()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isOpen, activeTab])

  // Ctrl+Enter / Cmd+Enter launches current valid selection from anywhere inside NewSessionDrawer
  useEffect(() => {
    if (!isOpen || isApiDrawerOpen) return undefined
    const handleShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (activeTab === 'offline' && selectedPack) {
          e.preventDefault()
          onStartOfflinePack(selectedPack)
        } else if (activeTab === 'custom' && wordsList.length > 0 && wordsList.length <= 25 && !hasInvalidChars) {
          e.preventDefault()
          onStartCustom()
        }
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [
    isOpen,
    isApiDrawerOpen,
    activeTab,
    selectedPack,
    wordsList.length,
    hasInvalidChars,
    onStartOfflinePack,
    onStartCustom,
  ])

  const handleToggleBankWord = (word) => {
    const lower = word.toLowerCase()
    const lines = inputText
      .split(/[\n,]+/)
      .map(s => s.trim())
      .filter(Boolean)

    if (lines.some(item => item.toLowerCase() === lower)) {
      onChangeInputText(lines.filter(item => item.toLowerCase() !== lower).join('\n'))
    } else {
      onChangeInputText([...lines, word].join('\n'))
    }
  }

  const handlePickRandomMixed = () => {
    const a = CEFR_WORD_BANK.filter(w => w.tier === 'a1-a2')
    const b = CEFR_WORD_BANK.filter(w => w.tier === 'b1-b2')
    const c = CEFR_WORD_BANK.filter(w => w.tier === 'c1-c2')
    const pick = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n)
    const chosen = [...pick(a, 3), ...pick(b, 4), ...pick(c, 3)].map(item => item.word)
    onChangeInputText(chosen.join('\n'))
  }

  const summaryWords = activeTab === 'offline'
    ? (selectedPack ? selectedPack.wordLevels : [])
    : wordsList.map(w => ({ word: w, level: BANK_LEVEL_MAP.get(w.toLowerCase()) || 'AI' }))

  const activeTargetLangObj = TARGET_LANGUAGES.find(l => l.code === targetLang) || TARGET_LANGUAGES[0]
  const detectedProvider = detectProviderFromKey(llmConfig?.apiKey) || PROVIDERS[llmConfig?.provider] || PROVIDERS.groq
  const personalProviderLabel = detectedProvider?.label || 'BYOK'
  const freeStatusTitle = typeof freeRemaining === 'number'
    ? t.aiStatusFreeRemaining(freeRemaining)
    : t.aiStatusFreeTitle
  const showAddKeyActionInError =
    errorCode === 'FREE_QUOTA_EXCEEDED' || errorCode === 'NO_SERVER_KEY' || errorCode === 'API_KEY_REQUIRED'

  const currentBottom = activeTab === 'offline'
    ? (selectedPack ? { mode: 'offline', pack: selectedPack } : null)
    : (wordsList.length > 0 ? { mode: 'custom', count: wordsList.length, invalid: hasInvalidChars } : null)

  const isBottomVisible = Boolean(isOpen && currentBottom)
  const currentSig = currentBottom
    ? `${currentBottom.mode}:${currentBottom.pack?.id || ''}:${currentBottom.count || 0}:${currentBottom.invalid ? 1 : 0}`
    : ''

  if (isBottomVisible && currentSig !== prevSnapSig) {
    setPrevSnapSig(currentSig)
    setCachedBottom(currentBottom)
  }

  const bottomData = currentBottom || cachedBottom

  return (
    <>
      <TopDrawer
        isOpen={isOpen}
        onClose={onClose}
        title={t.newSessionTitle}
        subtitle={t.newSessionSubtitle}
        closeLabel={t.topDrawerCloseHint}
        hasBottomDrawer={isBottomVisible}
      >
        <div className="launcher-shell">
          <div className="launcher-toolbar">
            <div className="mode-segmented" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'offline'}
                className={`seg-btn ${activeTab === 'offline' ? 'active' : ''}`}
                onClick={() => onChangeTab('offline')}
              >
                {t.modeOfflineTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'custom'}
                className={`seg-btn ${activeTab === 'custom' ? 'active' : ''}`}
                onClick={() => onChangeTab('custom')}
              >
                {t.modeCustomTab}
              </button>
            </div>

            <div className="launcher-lang-controls">
              <label className="select-inline">
                <span className="select-label">{t.langTransLabel}:</span>
                <select
                  className="select-field"
                  value={targetLang}
                  onChange={e => onChangeTargetLang(e.target.value)}
                >
                  {TARGET_LANGUAGES.map(lang => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div
            className="launcher-height-anim"
            style={gridHeight != null ? { height: `${gridHeight}px` } : undefined}
          >
            <div ref={gridContentRef} key={activeTab} className="launcher-grid anim-blur-fade">
              <div className="launcher-left-col">
                {activeTab === 'offline' ? (
                  <>
                    <div className="col-intro">
                      <h3 className="col-title">{t.offlineTitle}</h3>
                      <p className="col-sub">{t.offlineSubtitle}</p>
                    </div>

                    <div className="packs-grid-2x2">
                      {OFFLINE_MOCK_PACKS.map(pack => {
                        const isSelected = pack.id === selectedPack?.id
                        return (
                          <button
                            key={pack.id}
                            type="button"
                            className={`pack-card ${isSelected ? 'selected' : ''}`}
                            aria-pressed={isSelected}
                            onClick={() => onSelectPack(isSelected ? null : pack.id)}
                          >
                            <div className="pack-card-top">
                              <span className="cefr-tag lvl-b">{pack.badge}</span>
                              <span className="pack-count-tag">10 words</span>
                            </div>
                            <div className="pack-title">{pack.title[uiLang] || pack.title.en}</div>
                            <div className="pack-sub">{pack.subtitle[uiLang] || pack.subtitle.en}</div>
                          </button>
                        )
                      })}
                    </div>

                    {error && (
                      <div className="error-banner" role="alert">
                        <span className="error-icon">!</span>
                        <span>{error}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {(!hasBrowserKey || !isKeyBannerHidden) && (
                      <div className={`api-status-banner ${hasBrowserKey ? 'ready' : 'free'}`}>
                        <div className="api-status-left">
                          <span className={`ws-key-dot ${hasBrowserKey ? 'ready' : 'free'}`} />
                          <div>
                            <div className="api-status-title">
                              {hasBrowserKey
                                ? t.aiStatusPersonalTitle(personalProviderLabel)
                                : freeStatusTitle}
                            </div>
                            {!hasBrowserKey && <div className="api-status-sub">{t.keyRequiredBody}</div>}
                          </div>
                        </div>
                        <div className="api-status-actions">
                          <button type="button" className="btn-ghost btn-xs" onClick={onOpenApiDrawer}>
                            {hasBrowserKey ? t.navApiKey : t.aiAddOwnKeyBtn}
                          </button>
                          {hasBrowserKey && onDismissKeyBanner && (
                            <button
                              type="button"
                              className="banner-close-btn"
                              aria-label="Close banner"
                              onClick={onDismissKeyBanner}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="cefr-bank-box">
                      <div className="cefr-bank-header">
                        <span className="cefr-bank-label">{t.bankLabel}</span>
                        <div className="cefr-bank-controls">
                          <div className="bank-filter-pills">
                            {[
                              { id: 'all', label: t.bankAll },
                              { id: 'a1-a2', label: 'A1–A2' },
                              { id: 'b1-b2', label: 'B1–B2' },
                              { id: 'c1-c2', label: 'C1–C2' },
                            ].map(f => (
                              <button
                                key={f.id}
                                type="button"
                                className={`pill-option xs ${bankFilter === f.id ? 'active' : ''}`}
                                onClick={() => setBankFilter(f.id)}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                          <button type="button" className="btn-ghost btn-xs" onClick={handlePickRandomMixed}>
                            {t.bankRandomBtn}
                          </button>
                          {wordsList.length > 0 && (
                            <button type="button" className="btn-ghost btn-xs" onClick={() => onChangeInputText('')}>
                              {t.bankClearBtn}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="cefr-bank-chips cefr-bank-chips-scroll">
                        {filteredBank.map(item => {
                          const isPicked = selectedWordSet.has(item.word.toLowerCase())
                          return (
                            <button
                              key={item.word}
                              type="button"
                              className={`cefr-word-chip interactive ${isPicked ? 'picked' : ''}`}
                              aria-pressed={isPicked}
                              onClick={() => handleToggleBankWord(item.word)}
                            >
                              <span className={`cefr-tag ${levelClass(item.level)}`}>{item.level}</span>
                              <span>{item.word}</span>
                              <span className={`chip-check-slot ${isPicked ? 'visible' : ''}`} aria-hidden="true">
                                ✓
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="input-box-wrap">
                      <div className="input-label-row">
                        <span className="input-label">{t.inputLabel}</span>
                        <span className={`input-count ${wordsList.length > 25 ? 'over' : ''}`}>
                          {wordsList.length > 0 ? t.inputWordCount(wordsList.length) : t.inputEmpty}
                        </span>
                      </div>

                      <textarea
                        ref={textareaRef}
                        className={`textarea-box ${validationIssues.length > 0 || hasInvalidChars || wordsList.length > 25 ? 'has-issues' : ''}`}
                        value={inputText}
                        onChange={e => onChangeInputText(e.target.value)}
                        placeholder={t.inputPlaceholder}
                        spellCheck="false"
                      />

                      {hasInvalidChars && (
                        <div className="input-chars-warning" role="alert">
                          <span className="chars-warning-badge">{t.inputCharsWarnTitle}</span>
                          <span className="chars-warning-text">{t.inputCharsWarnBody}</span>
                        </div>
                      )}

                      {validationIssues.length > 0 && (
                        <div className="validation-panel" role="alert">
                          <div className="validation-header">
                            <span className="validation-badge">{t.inputCharsWarnTitle}</span>
                            <p className="validation-title">{t.validationTitle}</p>
                          </div>
                          <ul className="validation-list">
                            {validationIssues.map((iss, i) => (
                              <li key={i}>
                                <span className="val-word">"{iss.word}"</span>
                                <span className="val-sep">→</span>
                                <span className="val-reason">{iss.reason}</span>
                              </li>
                            ))}
                          </ul>
                          <button type="button" className="btn-remove-invalid" onClick={onRemoveInvalidWords}>
                            {t.validationRemoveBtn(validationIssues.length)}
                          </button>
                        </div>
                      )}

                      {error && (
                        <div className="error-banner" role="alert">
                          <span className="error-icon">!</span>
                          <span className="error-banner-msg">{error}</span>
                          {showAddKeyActionInError && (
                            <button
                              type="button"
                              className="btn-primary btn-xs error-action-btn"
                              onClick={onOpenApiDrawer}
                            >
                              {t.aiAddOwnKeyBtn} →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="launcher-right-col">
                <div className="summary-card">
                  <div className="summary-top">
                    <span className="cefr-tag lvl-b">
                      {activeTab === 'offline' ? t.launcherSummaryMock : t.launcherSummaryAi}
                    </span>
                    <span className="summary-lang-tag">{activeTargetLangObj.label}</span>
                  </div>

                  {activeTab === 'offline' && !selectedPack ? (
                    <div className="summary-empty-state">
                      <div className="summary-topic">{t.launcherOfflineEmptyTitle}</div>
                      <p className="summary-empty-text">{t.launcherOfflineEmptyDesc}</p>
                    </div>
                  ) : (
                    <>
                      <div className="summary-topic">
                        {activeTab === 'offline'
                          ? selectedPack.lesson.topic
                          : (wordsList.length > 0 ? t.launcherWordsReady(wordsList.length) : t.customTitle)}
                      </div>

                      <div className="summary-words-area">
                        <div className="summary-words-label">{t.offlinePreviewLabel}</div>
                        {summaryWords.length === 0 ? (
                          <p className="summary-empty-text">{t.launcherPreviewEmpty}</p>
                        ) : (
                          <div className="summary-words-chips">
                            {summaryWords.map(item => (
                              <span key={item.word} className="cefr-word-chip static">
                                <span className={`cefr-tag ${levelClass(item.level)}`}>{item.level}</span>
                                <span>{item.word}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </TopDrawer>

      <BottomDrawer isOpen={isBottomVisible} ariaLabel={t.newSessionTitle}>
        {bottomData?.mode === 'offline' && bottomData.pack ? (
          <div className="bottom-drawer-bar">
            <div className="bottom-drawer-status">
              <span className="cefr-tag lvl-b">{bottomData.pack.badge}</span>
              <div className="bottom-drawer-meta">
                <span className="bottom-drawer-title">
                  {bottomData.pack.title[uiLang] || bottomData.pack.title.en}
                </span>
                <span className="bottom-drawer-sub">
                  {t.wsSessionsWordsCount(bottomData.pack.wordLevels.length)} · {activeTargetLangObj.label}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn-primary btn-lg bottom-drawer-cta"
              onClick={() => onStartOfflinePack(bottomData.pack)}
            >
              <span className="bottom-drawer-cta-desktop">{t.offlineStartBtn}</span>
              <span className="bottom-drawer-cta-mobile">{t.offlineStartShortBtn}</span>
              <span aria-hidden="true">→</span>
              <kbd className="kbd-badge cta">Ctrl + ↵</kbd>
            </button>
          </div>
        ) : bottomData?.mode === 'custom' ? (
          <div className="bottom-drawer-bar">
            <div className="bottom-drawer-status">
              <span className={`cefr-tag ${bottomData.invalid || bottomData.count > 25 ? 'status-err' : 'lvl-b'}`}>
                {t.inputWordCount(bottomData.count)}
              </span>
              <div className="bottom-drawer-meta">
                <span className="bottom-drawer-title">{t.launcherWordsReady(bottomData.count)}</span>
                <span className="bottom-drawer-sub">
                  {activeTargetLangObj.label}
                  <span className="bottom-drawer-sub-extra">
                    {' · '}
                    {hasBrowserKey ? t.aiStatusPersonalTitle(personalProviderLabel) : freeStatusTitle}
                  </span>
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn-primary btn-lg bottom-drawer-cta"
              onClick={onStartCustom}
              disabled={wordsList.length === 0 || wordsList.length > 25 || hasInvalidChars}
            >
              <span className="bottom-drawer-cta-desktop">{t.startCustomBtn}</span>
              <span className="bottom-drawer-cta-mobile">{t.startCustomShortBtn}</span>
              <kbd className="kbd-badge cta">Ctrl + ↵</kbd>
            </button>
          </div>
        ) : null}
      </BottomDrawer>
    </>
  )
}
