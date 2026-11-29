import { useState } from 'react'
import { adaptLesson } from '../utils/sessionAdapter'
import { buildLessonShareUrl } from '../utils/shareUrl'
import { copyLessonMarkdown, downloadAnkiTsv } from '../utils/exportLesson'
import { TopDrawer } from './TopDrawer'

function formatDuration(secs) {
  const m = String(Math.floor((secs || 0) / 60)).padStart(2, '0')
  const s = String((secs || 0) % 60).padStart(2, '0')
  return `${m}:${s}`
}

function formatDate(iso, uiLang) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(uiLang === 'ru' ? 'ru-RU' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export function SessionActionsDrawer({
  t,
  uiLang,
  targetLang,
  isOpen,
  sessionItem,
  onClose,
  onReviewSession,
  onRetryRecall,
  onPracticeMissed,
  onDeleteSession,
}) {
  const [copiedKind, setCopiedKind] = useState(null)

  const total = sessionItem ? (sessionItem.totalQuestions || sessionItem.targetWords?.length || 0) : 0
  const score = sessionItem?.recallScore ?? 0
  const pct = total > 0 ? Math.round((score / total) * 100) : 0
  const missed = sessionItem?.missedWords || []
  const isMastered = missed.length === 0 && pct >= 80
  const statusClass = isMastered ? 'status-ok' : pct >= 50 ? 'lvl-b' : 'status-err'

  const modeLabel = !sessionItem
    ? ''
    : sessionItem.mode === 'mock'
      ? `${t.historyModeMock} · ${sessionItem.packLabel || ''}`
      : sessionItem.mode === 'shared'
        ? t.historyModeShared
        : t.historyModeAi

  const handleShare = async () => {
    if (!sessionItem) return
    try {
      const url = await buildLessonShareUrl(sessionItem.lesson)
      await navigator.clipboard.writeText(url)
      setCopiedKind('share')
      setTimeout(() => setCopiedKind(prev => (prev === 'share' ? null : prev)), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleExportAnki = () => {
    if (!sessionItem) return
    const adapted = adaptLesson(sessionItem.lesson, targetLang)
    downloadAnkiTsv(adapted)
  }

  const handleCopyMarkdown = async () => {
    if (!sessionItem) return
    try {
      const adapted = adaptLesson(sessionItem.lesson, targetLang)
      await copyLessonMarkdown(adapted)
      setCopiedKind('md')
      setTimeout(() => setCopiedKind(prev => (prev === 'md' ? null : prev)), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <TopDrawer
      isOpen={Boolean(isOpen && sessionItem)}
      onClose={onClose}
      title={sessionItem?.topic || t.sessionDrawerTitle}
      subtitle={sessionItem ? `${modeLabel} · ${formatDate(sessionItem.createdAt, uiLang)}` : ''}
      closeLabel={t.topDrawerCloseHint}
    >
      {sessionItem && (
        <div className="session-drawer-content">
          <div className="session-drawer-top-meta">
            <div className="session-drawer-badges">
              <span className={`cefr-tag ${statusClass}`}>
                {pct}% ({score}/{total})
              </span>
              <span className="cefr-tag">
                {formatDuration(sessionItem.elapsedSeconds)}
              </span>
              <span className="cefr-tag">
                {t.wsSessionsWordsCount(sessionItem.targetWords?.length || total)}
              </span>
            </div>

            <button
              type="button"
              className="ws-delete-btn"
              onClick={() => {
                onDeleteSession(sessionItem.id)
                onClose()
              }}
              title={t.historyDeleteTip}
              aria-label={t.historyDeleteTip}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
            </button>
          </div>

          {sessionItem.lesson?.step1_passage && (
            <div className="session-drawer-passage">
              {sessionItem.lesson.step1_passage}
            </div>
          )}

          {sessionItem.targetWords?.length > 0 && (
            <div className="session-drawer-words">
              {sessionItem.targetWords.map(word => {
                const isMissed = missed.includes(word)
                return (
                  <span
                    key={word}
                    className={`session-drawer-word ${isMissed ? 'missed' : 'ok'}`}
                  >
                    {word}
                  </span>
                )
              })}
            </div>
          )}

          <div className="session-drawer-actions">
            <div className="session-drawer-primary-btns">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  onClose()
                  onReviewSession(sessionItem)
                }}
              >
                {t.wsActionChunks}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  onClose()
                  onRetryRecall(sessionItem)
                }}
              >
                {t.wsActionRecall}
              </button>
              {missed.length > 0 && (
                <button
                  type="button"
                  className="btn-ghost warn"
                  onClick={() => {
                    onClose()
                    onPracticeMissed(missed)
                  }}
                >
                  {t.historyMissedBtn(missed.length)}
                </button>
              )}
            </div>

            <div className="session-drawer-util-btns">
              <button type="button" className="btn-util-chip" onClick={handleExportAnki}>
                ↓ {t.wsActionAnki}
              </button>
              <button type="button" className="btn-util-chip" onClick={handleCopyMarkdown}>
                {copiedKind === 'md' ? t.mdCopiedBtn : t.wsActionMd}
              </button>
              <button type="button" className="btn-util-chip" onClick={handleShare}>
                {copiedKind === 'share' ? t.shareCopiedBtn : t.wsActionShare}
              </button>
            </div>
          </div>
        </div>
      )}
    </TopDrawer>
  )
}
