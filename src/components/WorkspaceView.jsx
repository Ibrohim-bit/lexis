import { useEffect, useRef, useState } from 'react'
import { PROVIDERS, detectProviderFromKey } from '../../shared/elsPrompts'
import { OFFLINE_MOCK_PACKS, CEFR_WORD_BANK } from '../data/cefrPacks'
import { ThemeIcon } from './HeaderBar'
import { ProfileView } from './ProfileView'

function levelClass(level) {
  if (level === 'A1' || level === 'A2') return 'lvl-a'
  if (level === 'B1' || level === 'B2') return 'lvl-b'
  if (level === 'C1' || level === 'C2') return 'lvl-c'
  return 'lvl-custom'
}

function formatDuration(secs) {
  const m = String(Math.floor((secs || 0) / 60)).padStart(2, '0')
  const s = String((secs || 0) % 60).padStart(2, '0')
  return `${m}:${s}`
}

function RetentionRing({ pct, statusClass }) {
  const radius = 16
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, pct))
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className={`ws-ring-wrap ${statusClass}`} title={`${clamped}%`}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={radius} className="ws-ring-track" strokeWidth="2.5" fill="none" />
        <circle
          cx="20"
          cy="20"
          r={radius}
          className={`ws-ring-fill ${statusClass}`}
          strokeWidth="2.5"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="ws-ring-label">{clamped}%</span>
    </div>
  )
}

export function WorkspaceView({
  t,
  uiLang,
  targetLang,
  theme,
  onToggleTheme,
  onChangeUiLang,
  onChangeTargetLang,
  activeWsTab,
  onChangeWsTab,
  history,
  vocabStats,
  profile,
  onChangeProfile,
  hasAnyApiKey,
  hasBrowserKey,
  serverKeyConfigured,
  llmConfig,
  freeRemaining,
  isKeyBannerHidden = false,
  onDismissKeyBanner,
  pendingResume,
  onResumeSession,
  onDismissResume,
  onNavigateLanding,
  onOpenNewSession,
  onOpenApiDrawer,
  onOpenSessionDrawer,
  onResumeHistorySession,
  onDeleteSession,
  onStartOfflinePack,
  onPracticeWeakWords,
  onStartWithWords,
  onImportBackup,
  onResetAllData,
  isAnyOverlayOpen,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [sessionFilter, setSessionFilter] = useState('all')
  const [vocabFilter, setVocabFilter] = useState('all')
  const [levelFilter, setLevelFilter] = useState('all')
  const [selectedBankWords, setSelectedBankWords] = useState([])
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const searchInputRef = useRef(null)
  const deleteTimerRef = useRef(null)

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current)
    }
  }, [])

  const handleDeleteClick = (e, itemId) => {
    e.stopPropagation()
    if (confirmDeleteId === itemId) {
      if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current)
      setConfirmDeleteId(null)
      onDeleteSession?.(itemId)
      return
    }
    setConfirmDeleteId(itemId)
    if (deleteTimerRef.current) clearTimeout(deleteTimerRef.current)
    deleteTimerRef.current = setTimeout(() => {
      setConfirmDeleteId(prev => (prev === itemId ? null : prev))
    }, 4000)
  }

  // Ctrl+F / Cmd+F focuses Workspace search input cleanly when no drawer is open
  useEffect(() => {
    const handleKey = (e) => {
      if (isAnyOverlayOpen || activeWsTab === 'profile') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isAnyOverlayOpen, activeWsTab])

  const speakWord = (text) => {
    if (!canSpeak || !text) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'en-GB'
      utter.rate = 0.95
      window.speechSynthesis.speak(utter)
    } catch {
      // ignore speech errors
    }
  }

  const toggleBankWord = (word) => {
    const lower = word.toLowerCase()
    setSelectedBankWords(prev =>
      prev.some(w => w.toLowerCase() === lower)
        ? prev.filter(w => w.toLowerCase() !== lower)
        : [...prev, word]
    )
  }

  const handlePickRandom10 = () => {
    const a = CEFR_WORD_BANK.filter(w => w.tier === 'a1-a2')
    const b = CEFR_WORD_BANK.filter(w => w.tier === 'b1-b2')
    const c = CEFR_WORD_BANK.filter(w => w.tier === 'c1-c2')
    const pick = (arr, n) => [...arr].sort(() => Math.random() - 0.5).slice(0, n)
    setSelectedBankWords([...pick(a, 3), ...pick(b, 4), ...pick(c, 3)].map(item => item.word))
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredSessions = history.filter(item => {
    const isInProgress = item.status === 'in_progress'
    const total = item.totalQuestions || item.targetWords?.length || 0
    const score = item.recallScore ?? 0
    const pct = total > 0 ? Math.round((score / total) * 100) : 0
    const missed = item.missedWords || []
    const isMastered = !isInProgress && missed.length === 0 && pct >= 80

    if (sessionFilter === 'in_progress' && !isInProgress) return false
    if (sessionFilter === 'mastered' && !isMastered) return false
    if (sessionFilter === 'review' && (isInProgress || isMastered)) return false

    if (!normalizedQuery) return true
    const haystack = [
      item.topic || '',
      item.packLabel || '',
      item.lesson?.step1_passage || '',
      ...(item.targetWords || []),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(normalizedQuery)
  })

  const filteredPacks = OFFLINE_MOCK_PACKS.filter(pack => {
    if (levelFilter !== 'all') {
      const packIdLower = pack.id.toLowerCase()
      const matchesTier =
        packIdLower.includes(levelFilter) ||
        pack.wordLevels.some(wl => {
          const lvl = wl.level.toUpperCase()
          if (levelFilter === 'a1-a2') return lvl === 'A1' || lvl === 'A2'
          if (levelFilter === 'b1-b2') return lvl === 'B1' || lvl === 'B2'
          if (levelFilter === 'c1-c2') return lvl === 'C1' || lvl === 'C2'
          return false
        })
      if (!matchesTier) return false
    }

    if (!normalizedQuery) return true
    const haystack = [
      pack.title?.en || '',
      pack.title?.ru || '',
      pack.subtitle?.en || '',
      pack.subtitle?.ru || '',
      pack.badge || '',
      pack.lesson?.topic || '',
      pack.lesson?.step1_passage || '',
      ...(pack.wordLevels || []).map(w => w.word),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(normalizedQuery)
  })

  const filteredBankWords = CEFR_WORD_BANK.filter(item => {
    if (levelFilter !== 'all' && item.tier !== levelFilter) return false
    if (!normalizedQuery) return true
    return (
      item.word.toLowerCase().includes(normalizedQuery) ||
      item.level.toLowerCase().includes(normalizedQuery)
    )
  })

  const filteredVocabulary = vocabStats.vocabList.filter(entry => {
    if (vocabFilter === 'mastered' && entry.status !== 'mastered') return false
    if (vocabFilter === 'review' && entry.status !== 'review') return false

    if (!normalizedQuery) return true
    const haystack = [entry.word, entry.chunk || '', entry.translation || '', entry.lastTopic || '']
      .join(' ')
      .toLowerCase()
    return haystack.includes(normalizedQuery)
  })

  const retentionText = vocabStats.totalSessions > 0 ? `${vocabStats.retentionPct}%` : '—'
  const resumeTopic = pendingResume?.rawLesson?.topic || pendingResume?.sessionMeta?.packLabel || 'Saved Session'
  const resumeStepLabel = pendingResume?.currentStep ? (t.stepLabels[pendingResume.currentStep] || '') : ''
  const detectedProvider = detectProviderFromKey(llmConfig?.apiKey) || PROVIDERS[llmConfig?.provider] || PROVIDERS.groq
  const personalProviderLabel = detectedProvider?.label || 'BYOK'
  const freeStatusTitle = typeof freeRemaining === 'number'
    ? t.aiStatusFreeRemaining(freeRemaining)
    : t.aiStatusFreeTitle

  return (
    <div className="ws-shell">
      {/* ── TOP EDITORIAL BAR (No Sidebar, 4 Newsreader Tabs) ──────────── */}
      <header className="ws-topbar">
        <div className="ws-topbar-inner">
          <div className="ws-topbar-left">
            <nav className="ws-tabs" role="tablist" aria-label="Workspace sections">
              {[
                { id: 'sessions', label: t.wsTabSessions },
                { id: 'library', label: t.wsTabLibrary },
                { id: 'vocabulary', label: t.wsTabVocabulary },
                { id: 'profile', label: t.wsTabProfile },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeWsTab === tab.id}
                  className={`ws-tab-btn ${activeWsTab === tab.id ? 'active' : ''}`}
                  onClick={() => onChangeWsTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="ws-topbar-right">
            <button
              type="button"
              className={`ws-util-btn ${hasAnyApiKey ? 'key-configured' : ''}`}
              onClick={onOpenApiDrawer}
              title={t.apiModalTitle}
            >
              <span className={`ws-key-dot ${hasAnyApiKey ? 'ready' : 'idle'}`} />
              <span className="ws-util-label">{t.navApiKey}</span>
            </button>

            <button
              type="button"
              className="btn-primary ws-new-btn"
              onClick={onOpenNewSession}
            >
              <span className="ws-new-label-desktop">{t.wsNewSessionBtn}</span>
              <span className="ws-new-label-mobile">{t.wsNewSessionShortBtn}</span>
            </button>

            <div className="header-lang-switch" role="group" aria-label="Interface language">
              <button
                type="button"
                className={`lang-chip-btn ${uiLang === 'en' ? 'active' : ''}`}
                onClick={() => onChangeUiLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-chip-btn ${uiLang === 'ru' ? 'active' : ''}`}
                onClick={() => onChangeUiLang('ru')}
              >
                RU
              </button>
            </div>

            <button
              type="button"
              className="btn-header-control icon-only"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              aria-label="Toggle theme"
            >
              <ThemeIcon theme={theme} />
            </button>

            <button
              type="button"
              className="btn-header-control icon-only"
              onClick={onNavigateLanding}
              title={t.navBackToLanding}
              aria-label={t.navBackToLanding}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN EDITORIAL CONTENT (max-w-5xl mx-auto) ──────────────────── */}
      <main className="ws-main">
        <div className="ws-container">

          {/* Micro-stats line + Hybrid AI status + resume banner */}
          <div className="ws-submeta-row">
            <div className="ws-submeta-top-group">
              <p className="ws-micro-stats">
                {t.wsMicroStats(vocabStats.totalSessions, vocabStats.masteredCount, retentionText)}
              </p>

              {(!hasBrowserKey || !isKeyBannerHidden) && (
                <div className={`ws-ai-status-pill ${hasBrowserKey ? 'personal' : 'free'}`}>
                  <span className={`ws-key-dot ${hasBrowserKey ? 'ready' : 'free'}`} />
                  <span className="ws-ai-status-label">
                    {hasBrowserKey ? t.aiStatusPersonalTitle(personalProviderLabel) : freeStatusTitle}
                  </span>
                  {!hasBrowserKey ? (
                    <button type="button" className="ws-ai-upgrade-btn" onClick={onOpenApiDrawer}>
                      {t.aiAddOwnKeyBtn}
                    </button>
                  ) : (
                    <>
                      <button type="button" className="ws-ai-upgrade-btn subtle" onClick={onOpenApiDrawer}>
                        {t.navApiKey}
                      </button>
                      {onDismissKeyBanner && (
                        <button
                          type="button"
                          className="banner-close-btn"
                          aria-label="Close banner"
                          onClick={onDismissKeyBanner}
                        >
                          ×
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {pendingResume && (
              <div className="ws-resume-inline">
                <span className="ws-resume-text">
                  <strong>{t.resumeBannerTitle}:</strong> {resumeTopic}
                  {resumeStepLabel ? ` (${resumeStepLabel})` : ''}
                </span>
                <div className="ws-resume-btns">
                  <button type="button" className="btn-ghost btn-xs" onClick={onDismissResume}>
                    {t.resumeDismissBtn}
                  </button>
                  <button type="button" className="btn-primary btn-xs" onClick={onResumeSession}>
                    {t.resumeBannerBtn}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Search & Filters Toolbar (for Sessions / Library / Vocabulary tabs) */}
          {activeWsTab !== 'profile' && (
            <div className="ws-controls-bar">
              <div className="ws-search-wrap">
                <svg
                  className="ws-search-icon"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  className="ws-search-input"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      if (searchQuery) setSearchQuery('')
                      else e.currentTarget.blur()
                    }
                  }}
                  placeholder={t.wsSearchPlaceholder}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="ws-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label={t.wsSearchClear}
                  >
                    ✕
                  </button>
                )}
              </div>

              {activeWsTab === 'library' ? (
                <div className="ws-filter-group" role="group" aria-label="CEFR Level filter">
                  {[
                    { id: 'all', label: t.wsFilterAll },
                    { id: 'a1-a2', label: 'A1–A2' },
                    { id: 'b1-b2', label: 'B1–B2' },
                    { id: 'c1-c2', label: 'C1–C2' },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      className={`ws-filter-btn ${levelFilter === f.id ? 'active' : ''}`}
                      onClick={() => setLevelFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : activeWsTab === 'sessions' ? (
                <div className="ws-filter-group" role="group" aria-label="Session filter">
                  {[
                    { id: 'all', label: t.wsFilterAll },
                    { id: 'in_progress', label: t.wsFilterInProgress },
                    { id: 'review', label: t.wsFilterReview },
                    { id: 'mastered', label: t.wsFilterMastered },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      className={`ws-filter-btn ${sessionFilter === f.id ? 'active' : ''}`}
                      onClick={() => setSessionFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="ws-filter-group" role="group" aria-label="Mastery filter">
                  {[
                    { id: 'all', label: t.wsFilterAll },
                    { id: 'review', label: t.wsFilterReview },
                    { id: 'mastered', label: t.wsFilterMastered },
                  ].map(f => (
                    <button
                      key={f.id}
                      type="button"
                      className={`ws-filter-btn ${vocabFilter === f.id ? 'active' : ''}`}
                      onClick={() => setVocabFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Animated Tab Transition Panel */}
          <div key={activeWsTab} className="anim-blur-fade">
            {/* ── TAB 1: SESSIONS INDEX (click opens TopDrawer quick actions) ── */}
            {activeWsTab === 'sessions' && (
              <section className="ws-index-section" aria-label={t.wsTabSessions}>
                {history.length === 0 ? (
                  <div className="ws-empty-state">
                    <h2 className="ws-empty-title">{t.wsSessionsEmpty}</h2>
                    <p className="ws-empty-sub">{t.wsSessionsEmptySub}</p>
                    <div className="ws-empty-actions">
                      <button type="button" className="btn-primary" onClick={onOpenNewSession}>
                        {t.wsSessionsEmptyAction}
                      </button>
                      <button type="button" className="btn-ghost" onClick={() => onChangeWsTab('library')}>
                        {t.wsTabLibrary} →
                      </button>
                    </div>
                  </div>
                ) : filteredSessions.length === 0 ? (
                  <div className="ws-empty-state">
                    <p className="ws-empty-sub">{t.wsFilterEmpty}</p>
                  </div>
                ) : (
                  <div className="ws-index-list">
                    {filteredSessions.map((item, idx) => {
                      const num = String(idx + 1).padStart(3, '0')
                      const isInProgress = item.status === 'in_progress'
                      const total = item.totalQuestions || item.targetWords?.length || 0
                      const score = item.recallScore ?? 0
                      const pct = total > 0 ? Math.round((score / total) * 100) : 0
                      const missed = item.missedWords || []
                      const isMastered = !isInProgress && missed.length === 0 && pct >= 80
                      const statusClass = isMastered ? 'success' : pct >= 50 ? 'indigo' : 'error'
                      const previewText = item.lesson?.step1_passage || (item.targetWords || []).join(', ')
                      const stepBadgeLabel = t.wsSessionStepNames?.[item.step] || item.step || 'STEP_1'
                      const isConfirmingDelete = confirmDeleteId === item.id

                      return (
                        <div key={item.id} className="ws-row-block">
                          <div
                            className={`ws-index-row clickable anim-stagger ${isInProgress ? 'is-in-progress' : ''}`}
                            style={{ '--stagger-idx': Math.min(idx, 10) }}
                            role="button"
                            tabIndex={0}
                            onClick={() => (isInProgress ? onResumeHistorySession?.(item) : onOpenSessionDrawer(item))}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                if (isInProgress) {
                                  onResumeHistorySession?.(item)
                                } else {
                                  onOpenSessionDrawer(item)
                                }
                              }
                            }}
                          >
                            <div className="ws-row-num-col">
                              <span className="ws-row-num">{num}</span>
                              <span className="cefr-tag lvl-custom">
                                {item.mode === 'mock' ? (item.packLabel || 'CEFR') : item.mode === 'shared' ? 'LINK' : 'AI'}
                              </span>
                            </div>

                            <div className="ws-row-main">
                              <h3 className="ws-row-title">{item.topic || 'Academic Session'}</h3>
                              <p className="ws-row-preview">{previewText}</p>
                            </div>

                            <div className="ws-row-meta">
                              <span className="ws-meta-mono">{formatDuration(item.elapsedSeconds)}</span>
                              <span className="ws-meta-mono">{t.wsSessionsWordsCount(item.targetWords?.length || total)}</span>
                              {isInProgress ? (
                                <div className="ws-inprogress-group">
                                  <span className="ws-inprogress-badge">{t.wsSessionInProgressBadge}</span>
                                  <span className="ws-step-pill">{stepBadgeLabel}</span>
                                </div>
                              ) : (
                                <RetentionRing pct={pct} statusClass={statusClass} />
                              )}
                              <button
                                type="button"
                                className={isConfirmingDelete ? 'ws-row-delete-confirm' : 'ws-row-delete-btn'}
                                onClick={e => handleDeleteClick(e, item.id)}
                                onKeyDown={e => e.stopPropagation()}
                                title={t.wsDeleteSessionTitle}
                                aria-label={t.wsDeleteSessionTitle}
                              >
                                {isConfirmingDelete ? (
                                  <span>{t.wsDeleteConfirmBtn}</span>
                                ) : (
                                  <svg
                                    width="15"
                                    height="15"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                    <path d="M10 11v6" />
                                    <path d="M14 11v6" />
                                    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                  </svg>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ── TAB 2: LIBRARY (4 CEFR Packs + 30-Word Bank) ────────────── */}
            {activeWsTab === 'library' && (
              <section className="ws-library-section" aria-label={t.wsTabLibrary}>
                <div className="ws-section-head">
                  <div>
                    <h2 className="ws-section-title">{t.wsLibraryPacksHeading}</h2>
                    <p className="ws-section-sub">{t.wsLibraryPacksSub}</p>
                  </div>
                </div>

                {filteredPacks.length === 0 ? (
                  <div className="ws-empty-state compact">
                    <p className="ws-empty-sub">{t.wsFilterEmpty}</p>
                  </div>
                ) : (
                  <div className="ws-index-list">
                    {filteredPacks.map((pack, idx) => (
                      <div
                        key={pack.id}
                        className="ws-index-row anim-stagger"
                        style={{ '--stagger-idx': Math.min(idx, 10) }}
                      >
                        <div className="ws-row-num-col">
                          <span className="ws-row-num">{String(idx + 1).padStart(3, '0')}</span>
                          <span className="cefr-tag lvl-b">{pack.badge}</span>
                        </div>

                        <div className="ws-row-main">
                          <h3 className="ws-row-title">{pack.title[uiLang] || pack.title.en}</h3>
                          <p className="ws-row-preview">
                            {pack.subtitle[uiLang] || pack.subtitle.en} — {pack.lesson.step1_passage}
                          </p>
                        </div>

                        <div className="ws-row-meta">
                          <span className="ws-meta-mono">{t.wsSessionsWordsCount(pack.wordLevels.length)}</span>
                          <button
                            type="button"
                            className="btn-ghost btn-xs ws-start-pack-btn"
                            onClick={() => onStartOfflinePack(pack)}
                          >
                            {t.wsLibraryStartPack} →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="ws-bank-section">
                  <div className="ws-section-head">
                    <div>
                      <h2 className="ws-section-title">{t.wsLibraryBankHeading}</h2>
                      <p className="ws-section-sub">{t.wsLibraryBankSub}</p>
                    </div>
                    <div className="ws-bank-actions">
                      <button type="button" className="btn-ghost btn-xs" onClick={handlePickRandom10}>
                        {t.bankRandomBtn}
                      </button>
                      {selectedBankWords.length > 0 && (
                        <>
                          <button
                            type="button"
                            className="btn-ghost btn-xs"
                            onClick={() => setSelectedBankWords([])}
                          >
                            {t.bankClearBtn}
                          </button>
                          <button
                            type="button"
                            className="btn-primary btn-xs"
                            onClick={() => onStartWithWords(selectedBankWords)}
                          >
                            {t.wsLibraryGenerateBtn(selectedBankWords.length)} →
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="cefr-bank-chips ws-bank-grid">
                    {filteredBankWords.map(item => {
                      const isPicked = selectedBankWords.some(
                        w => w.toLowerCase() === item.word.toLowerCase()
                      )
                      return (
                        <button
                          key={item.word}
                          type="button"
                          className={`cefr-word-chip interactive ${isPicked ? 'picked' : ''}`}
                          onClick={() => toggleBankWord(item.word)}
                        >
                          <span className={`cefr-tag ${levelClass(item.level)}`}>{item.level}</span>
                          <span>{item.word}</span>
                          {isPicked && <span className="chip-check">✓</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* ── TAB 3: VOCABULARY GLOSSARY ──────────────────────────────── */}
            {activeWsTab === 'vocabulary' && (
              <section className="ws-vocab-section" aria-label={t.wsTabVocabulary}>
                {vocabStats.weakWords.length > 0 && (
                  <div className="ws-vocab-toolbar">
                    <button
                      type="button"
                      className="btn-primary btn-xs"
                      onClick={() => onPracticeWeakWords(vocabStats.weakWords.slice(0, 25))}
                    >
                      {t.wsVocabPracticeWeak(vocabStats.weakWords.length)} →
                    </button>
                  </div>
                )}

                {vocabStats.vocabList.length === 0 ? (
                  <div className="ws-empty-state">
                    <p className="ws-empty-sub">{t.wsVocabEmpty}</p>
                  </div>
                ) : filteredVocabulary.length === 0 ? (
                  <div className="ws-empty-state">
                    <p className="ws-empty-sub">{t.wsFilterEmpty}</p>
                  </div>
                ) : (
                  <div className="ws-index-list">
                    {filteredVocabulary.map((entry, idx) => (
                      <div
                        key={entry.key}
                        className="ws-index-row anim-stagger"
                        style={{ '--stagger-idx': Math.min(idx, 10) }}
                      >
                        <div className="ws-row-num-col">
                          <span className="ws-row-num">{String(idx + 1).padStart(3, '0')}</span>
                        </div>

                        <div className="ws-row-main">
                          <div className="ws-vocab-word-line">
                            <span className="ws-vocab-word">{entry.word}</span>
                            {canSpeak && (
                              <button
                                type="button"
                                className="ws-speak-btn"
                                onClick={() => speakWord(entry.chunk || entry.word)}
                                title={t.step2ListenTip}
                                aria-label={t.step2ListenTip}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                                </svg>
                              </button>
                            )}
                            {entry.chunk && (
                              <span className="ws-vocab-chunk">{entry.chunk}</span>
                            )}
                          </div>
                          {(entry.translation || entry.lastTopic) && (
                            <p className="ws-row-preview">
                              {entry.translation ? `${entry.translation} · ` : ''}
                              {entry.lastTopic}
                            </p>
                          )}
                        </div>

                        <div className="ws-row-meta">
                          <span className="ws-meta-mono">{t.wsVocabSeen(entry.attempts)}</span>
                          {entry.misses > 0 && (
                            <span className="ws-meta-miss">{t.wsVocabMisses(entry.misses)}</span>
                          )}
                          <span className={`cefr-tag ${entry.status === 'mastered' ? 'status-ok' : 'status-err'}`}>
                            {entry.status === 'mastered' ? t.wsVocabStatusMastered : t.wsVocabStatusReview}
                          </span>
                          <button
                            type="button"
                            className="btn-ghost btn-xs"
                            onClick={() => onPracticeWeakWords([entry.word])}
                          >
                            {t.wsVocabPracticeOne}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ── TAB 4: LEARNER PROFILE & DATA ───────────────────────────── */}
            {activeWsTab === 'profile' && (
              <ProfileView
                t={t}
                uiLang={uiLang}
                targetLang={targetLang}
                profile={profile}
                onChangeProfile={onChangeProfile}
                onChangeUiLang={onChangeUiLang}
                onChangeTargetLang={onChangeTargetLang}
                vocabStats={vocabStats}
                history={history}
                hasAnyApiKey={hasAnyApiKey}
                hasBrowserKey={hasBrowserKey}
                serverKeyConfigured={serverKeyConfigured}
                onOpenApiDrawer={onOpenApiDrawer}
                onPracticeWeakWords={onPracticeWeakWords}
                onImportBackup={onImportBackup}
                onResetAllData={onResetAllData}
              />
            )}
          </div>

        </div>
      </main>

      {/* Mobile Floating Bottom Navigation Dock (< 768px only) */}
      <nav className="ws-mobile-dock" role="tablist" aria-label="Mobile workspace navigation">
        {[
          {
            id: 'sessions',
            label: t.wsTabSessions,
            icon: (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 9h8M8 13h8M8 17h5" />
              </svg>
            ),
          },
          {
            id: 'library',
            label: t.wsTabLibrary,
            icon: (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            ),
          },
          {
            id: 'vocabulary',
            label: t.wsTabVocabulary,
            icon: (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
              </svg>
            ),
          },
          {
            id: 'profile',
            label: t.wsTabProfile,
            icon: (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            ),
          },
        ].map(tab => {
          const isActive = activeWsTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`ws-mobile-dock-btn ${isActive ? 'active' : ''}`}
              onClick={() => onChangeWsTab(tab.id)}
            >
              {tab.icon}
              <span className="ws-mobile-dock-label">{tab.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
