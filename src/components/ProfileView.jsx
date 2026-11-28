import { useRef, useState } from 'react'
import { TARGET_LANGUAGES } from '../i18n/translations'
import { VALID_GOALS } from '../utils/storage'

function formatPracticeTime(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds || 0))
  const hours = Math.floor(secs / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  const rem = secs % 60
  if (hours > 0) return `${hours}h ${mins}m`
  if (mins > 0) return `${mins}m ${rem}s`
  return `${rem}s`
}

export function ProfileView({
  t,
  uiLang,
  targetLang,
  profile,
  onChangeProfile,
  onChangeUiLang,
  onChangeTargetLang,
  vocabStats,
  history,
  hasAnyApiKey,
  hasBrowserKey,
  serverKeyConfigured,
  onOpenApiDrawer,
  onPracticeWeakWords,
  onImportBackup,
  onResetAllData,
}) {
  const fileInputRef = useRef(null)
  const [importFeedback, setImportFeedback] = useState({ type: '', text: '' })
  const [confirmReset, setConfirmReset] = useState(false)

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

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

  // Words ordered by highest number of misses in Blind Recall
  const weakList = [...vocabStats.vocabList]
    .filter(item => item.misses > 0 || item.status === 'review')
    .sort((a, b) => b.misses - a.misses || b.attempts - a.attempts || a.word.localeCompare(b.word))

  const handleExportBackup = () => {
    const payload = {
      version: 1,
      app: 'Lexis',
      exportedAt: new Date().toISOString(),
      profile,
      langPrefs: { uiLang, targetLang },
      history,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lexis-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportFeedback({ type: '', text: '' })
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)

      // Support both raw history array and structured Lexis backup object
      const rawHistory = Array.isArray(parsed)
        ? parsed
        : (parsed && Array.isArray(parsed.history) ? parsed.history : null)

      if (!rawHistory) throw new Error('Invalid backup format')

      const validItems = rawHistory.filter(
        item => item && item.id && item.lesson && Array.isArray(item.targetWords)
      )
      if (validItems.length === 0 && rawHistory.length > 0) {
        throw new Error('No valid session items')
      }

      onImportBackup({
        history: validItems,
        profile: !Array.isArray(parsed) ? parsed.profile : undefined,
        langPrefs: !Array.isArray(parsed) ? parsed.langPrefs : undefined,
      })
      setImportFeedback({ type: 'ok', text: t.profileImportOk(validItems.length) })
    } catch {
      setImportFeedback({ type: 'err', text: t.historyImportBad })
    } finally {
      e.target.value = ''
    }
  }

  const retentionValue = vocabStats.totalSessions > 0 ? `${vocabStats.retentionPct}%` : '—'

  return (
    <div className="profile-view">
      {/* ── SECTION 1: PROFILE CARD ─────────────────────────────────────── */}
      <section className="profile-section">
        <div className="profile-section-head">
          <div>
            <div className="profile-section-kicker">{t.profileKicker}</div>
            <h2 className="profile-section-title">{t.profileTitle}</h2>
          </div>
        </div>

        <div className="profile-identity-card">
          <label className="profile-field">
            <span className="profile-field-label">{t.profileNameLabel}</span>
            <input
              type="text"
              className="profile-name-input"
              value={profile.name}
              onChange={e => onChangeProfile({ ...profile, name: e.target.value })}
              placeholder={t.profileNamePlaceholder}
              maxLength={48}
            />
          </label>

          <div className="profile-field">
            <span className="profile-field-label">{t.profileGoalLabel}</span>
            <div className="profile-goals-row" role="group" aria-label={t.profileGoalLabel}>
              {VALID_GOALS.map(goal => (
                <button
                  key={goal}
                  type="button"
                  className={`profile-goal-btn ${profile.goal === goal ? 'active' : ''}`}
                  onClick={() => onChangeProfile({ ...profile, goal })}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 2: PROGRESS SUMMARY ─────────────────────────────────── */}
      <section className="profile-section">
        <div className="profile-section-head">
          <div>
            <div className="profile-section-kicker">{t.profileProgressKicker}</div>
            <h2 className="profile-section-title">{t.profileProgressTitle}</h2>
          </div>
        </div>

        <div className="profile-stats-grid">
          <div className="profile-stat-cell">
            <span className="profile-stat-label">{t.statsSessionsLabel}</span>
            <span className="profile-stat-value">{vocabStats.totalSessions}</span>
          </div>
          <div className="profile-stat-cell">
            <span className="profile-stat-label">{t.statsMasteredLabel}</span>
            <span className={`profile-stat-value ${vocabStats.masteredCount > 0 ? 'success' : ''}`}>
              {vocabStats.masteredCount}
            </span>
          </div>
          <div className="profile-stat-cell">
            <span className="profile-stat-label">{t.statsRetentionLabel}</span>
            <span className={`profile-stat-value ${vocabStats.totalSessions > 0 && vocabStats.retentionPct >= 80 ? 'success' : 'accent'}`}>
              {retentionValue}
            </span>
          </div>
          <div className="profile-stat-cell">
            <span className="profile-stat-label">{t.statsStreakLabel}</span>
            <span className="profile-stat-value accent">{vocabStats.streakDays}d</span>
          </div>
          <div className="profile-stat-cell">
            <span className="profile-stat-label">{t.profileTotalTimeLabel}</span>
            <span className="profile-stat-value">{formatPracticeTime(vocabStats.totalSeconds)}</span>
          </div>
        </div>
      </section>

      {/* ── SECTION 3: WEAK WORDS TO REVIEW ─────────────────────────────── */}
      <section className="profile-section">
        <div className="profile-section-head">
          <div>
            <div className="profile-section-kicker">{t.profileWeakKicker}</div>
            <h2 className="profile-section-title">{t.profileWeakTitle}</h2>
          </div>

          {weakList.length > 0 && (
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={() => onPracticeWeakWords(weakList.slice(0, 25).map(w => w.word))}
            >
              {t.wsVocabPracticeWeak(weakList.length)} →
            </button>
          )}
        </div>

        {weakList.length === 0 ? (
          <div className="ws-empty-state compact">
            <p className="ws-empty-sub">{t.profileWeakEmpty}</p>
          </div>
        ) : (
          <div className="ws-index-list">
            {weakList.slice(0, 12).map((entry, idx) => (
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
                    {entry.chunk && <span className="ws-vocab-chunk">{entry.chunk}</span>}
                  </div>
                  {(entry.translation || entry.lastTopic) && (
                    <p className="ws-row-preview">
                      {entry.translation ? `${entry.translation} · ` : ''}
                      {entry.lastTopic}
                    </p>
                  )}
                </div>

                <div className="ws-row-meta">
                  <span className="ws-meta-miss">{t.wsVocabMisses(entry.misses)}</span>
                  <span className={`cefr-tag ${entry.status === 'mastered' ? 'status-ok' : 'status-err'}`}>
                    {entry.status === 'mastered' ? t.wsVocabStatusMastered : t.wsVocabStatusReview}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── SECTION 4: PREFERENCES & DATA ───────────────────────────────── */}
      <section className="profile-section">
        <div className="profile-section-head">
          <div>
            <div className="profile-section-kicker">{t.profilePrefsKicker}</div>
            <h2 className="profile-section-title">{t.profilePrefsTitle}</h2>
          </div>
        </div>

        <div className="profile-prefs-grid">
          <div className="profile-pref-card">
            <div className="profile-pref-row">
              <span className="profile-pref-label">{t.profileUiLangLabel}</span>
              <div className="header-lang-switch" role="group" aria-label={t.profileUiLangLabel}>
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
            </div>

            <div className="profile-pref-row">
              <span className="profile-pref-label">{t.profileTargetLangLabel}</span>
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
            </div>
          </div>

          <div className="profile-pref-card">
            <div className="profile-pref-row">
              <span className="profile-pref-label">{t.profileApiStatusLabel}</span>
              <div className="api-status-left">
                <span className={`ws-key-dot ${hasAnyApiKey ? 'ready' : 'idle'}`} />
                <span className="ws-meta-mono">
                  {hasAnyApiKey
                    ? (hasBrowserKey ? t.keyConnectedBrowser : (serverKeyConfigured ? t.keyConnectedServer : t.navApiKeyReady))
                    : t.profileApiOfflineOnly}
                </span>
              </div>
            </div>

            <div className="profile-pref-row">
              <span className="profile-pref-label">{t.navApiKey}</span>
              <button type="button" className="btn-ghost btn-xs" onClick={onOpenApiDrawer}>
                {t.profileApiBtnChange}
              </button>
            </div>
          </div>
        </div>

        <div className="profile-data-bar">
          <div className="profile-data-left">
            <button type="button" className="btn-ghost btn-xs" onClick={handleExportBackup}>
              {t.profileExportBtn}
            </button>
            <button type="button" className="btn-ghost btn-xs" onClick={() => fileInputRef.current?.click()}>
              {t.profileImportBtn}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
            {importFeedback.text && (
              <span className={importFeedback.type === 'err' ? 'drawer-error' : 'profile-feedback-msg'}>
                {importFeedback.text}
              </span>
            )}
          </div>

          {!confirmReset ? (
            <button
              type="button"
              className="btn-ghost btn-xs danger"
              onClick={() => setConfirmReset(true)}
            >
              {t.profileResetBtn}
            </button>
          ) : (
            <div className="profile-reset-inline">
              <span className="profile-reset-warn">{t.profileResetConfirmText}</span>
              <button
                type="button"
                className="btn-ghost btn-xs danger"
                onClick={() => {
                  onResetAllData()
                  setConfirmReset(false)
                }}
              >
                {t.profileResetConfirmBtn}
              </button>
              <button
                type="button"
                className="btn-ghost btn-xs"
                onClick={() => setConfirmReset(false)}
              >
                {t.profileResetCancelBtn}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
