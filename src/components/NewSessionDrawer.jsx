import { useMemo, useState } from 'react'
import { CEFR_WORD_BANK, OFFLINE_MOCK_PACKS } from '../data/cefrPacks'
import { TARGET_LANGUAGES } from '../i18n/translations'
import { TopDrawer } from './TopDrawer'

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
  onStartCustom,
  hasAnyApiKey,
  hasBrowserKey,
  onOpenApiDrawer,
  textareaRef,
}) {
  const [bankFilter, setBankFilter] = useState('all')

  const selectedPack = useMemo(
    () => OFFLINE_MOCK_PACKS.find(p => p.id === selectedPackId) || OFFLINE_MOCK_PACKS[0],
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
    ? selectedPack.wordLevels
    : wordsList.map(w => ({ word: w, level: BANK_LEVEL_MAP.get(w.toLowerCase()) || 'AI' }))

  const activeTargetLangObj = TARGET_LANGUAGES.find(l => l.code === targetLang) || TARGET_LANGUAGES[0]

  return (
    <TopDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={t.newSessionTitle}
      subtitle={t.newSessionSubtitle}
      closeLabel={t.topDrawerCloseHint}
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

        <div className="launcher-grid">
          <div className="launcher-left-col">
            {activeTab === 'offline' ? (
              <>
                <div className="col-intro">
                  <h3 className="col-title">{t.offlineTitle}</h3>
                  <p className="col-sub">{t.offlineSubtitle}</p>
                </div>

                <div className="packs-grid-2x2">
                  {OFFLINE_MOCK_PACKS.map(pack => {
                    const isSelected = pack.id === selectedPack.id
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        className={`pack-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectPack(pack.id)}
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
                <div className={`api-status-banner ${hasAnyApiKey ? 'ready' : 'missing'}`}>
                  <div className="api-status-left">
                    <span className={`ws-key-dot ${hasAnyApiKey ? 'ready' : 'idle'}`} />
                    <div>
                      <div className="api-status-title">
                        {hasAnyApiKey
                          ? (hasBrowserKey ? t.keyConnectedBrowser : t.keyConnectedServer)
                          : t.keyRequiredTitle}
                      </div>
                      {!hasAnyApiKey && <div className="api-status-sub">{t.keyRequiredBody}</div>}
                    </div>
                  </div>
                  <button type="button" className="btn-ghost btn-xs" onClick={onOpenApiDrawer}>
                    {hasAnyApiKey ? t.navApiKey : t.keyConfigureBtn}
                  </button>
                </div>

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

                  <div className="cefr-bank-chips">
                    {filteredBank.map(item => {
                      const isPicked = selectedWordSet.has(item.word.toLowerCase())
                      return (
                        <button
                          key={item.word}
                          type="button"
                          className={`cefr-word-chip interactive ${isPicked ? 'picked' : ''}`}
                          onClick={() => handleToggleBankWord(item.word)}
                        >
                          <span className={`cefr-tag ${levelClass(item.level)}`}>{item.level}</span>
                          <span>{item.word}</span>
                          {isPicked && <span className="chip-check">✓</span>}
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
                    onKeyDown={e => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault()
                        if (!hasInvalidChars && wordsList.length > 0 && wordsList.length <= 25) {
                          onStartCustom()
                        }
                      }
                    }}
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
                      <span>{error}</span>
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

              <div className="summary-cta-footer">
                {activeTab === 'offline' ? (
                  <button
                    type="button"
                    className="btn-primary btn-lg full-width"
                    onClick={() => onStartOfflinePack(selectedPack)}
                  >
                    <span>{t.offlineStartBtn}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary btn-lg full-width"
                    onClick={onStartCustom}
                    disabled={wordsList.length === 0 || wordsList.length > 25 || hasInvalidChars}
                  >
                    <span>{t.startCustomBtn}</span>
                    <kbd className="kbd-badge cta">Ctrl + ↵</kbd>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </TopDrawer>
  )
}
