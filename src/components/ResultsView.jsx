import { useMemo, useState } from 'react'
import { getHighlightedTextSegments, isMatch } from '../utils/normalize'
import { buildLessonShareUrl } from '../utils/shareUrl'
import { copyLessonMarkdown, downloadAnkiTsv } from '../utils/exportLesson'

function formatTime(secs) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0')
  const s = String(secs % 60).padStart(2, '0')
  return `${m}:${s}`
}

export function ResultsView({
  t,
  session,
  rawLesson,
  recallAnswers,
  recallScore,
  elapsed,
  onRestart,
  onRetryRecall,
  onPracticeMissed,
  restartBtnRef,
}) {
  const [copiedKind, setCopiedKind] = useState(null)
  const [showPassage, setShowPassage] = useState(false)

  const highlightedPassage = useMemo(() => {
    if (!session?.text) return null
    const allTargets = [
      ...(session.definitions || []).flatMap(d => d.acceptableVariants || [d.targetWord]),
      ...(session.targetWords || []),
    ].filter(Boolean)

    if (allTargets.length === 0) return session.text

    const segments = getHighlightedTextSegments(session.text, allTargets)
    return segments.map((seg, idx) => (
      seg.highlighted ? (
        <span key={idx} className="highlighted-match revealed">
          {seg.text}
        </span>
      ) : seg.text
    ))
  }, [session])

  const total = session.recallQuestions.length || 1
  const pct = Math.round((recallScore / total) * 100)
  const scoreClass = pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low'

  const missedWords = session.recallQuestions
    .filter(q => !isMatch(recallAnswers[q.id] || '', q.acceptableVariants))
    .map(q => q.correctWord)
    .filter(Boolean)

  const handleShare = async () => {
    try {
      const url = await buildLessonShareUrl(rawLesson || session)
      await navigator.clipboard.writeText(url)
      setCopiedKind('share')
      setTimeout(() => setCopiedKind(prev => (prev === 'share' ? null : prev)), 2200)
    } catch {
      // Ignore clipboard failures
    }
  }

  const handleCopyMd = async () => {
    try {
      await copyLessonMarkdown(session)
      setCopiedKind('md')
      setTimeout(() => setCopiedKind(prev => (prev === 'md' ? null : prev)), 2200)
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="results-container">
      <div className="results-card-wrap">
        <div className="results-score-block">
          <div className={`big-score ${scoreClass}`}>
            {pct}
            <span className="big-score-pct">%</span>
          </div>
          <div className="big-score-label">{t.resultsLabel}</div>
          <div className="results-time">
            <span className="results-time-label">{t.resultsTime}</span>
            <span className="results-time-value">{formatTime(elapsed)}</span>
          </div>
          <div className="results-saved-badge">✓ {t.resultsSavedBadge}</div>
        </div>

        <div className="results-info">
          <h2 className="results-title">{t.resultsTitle}</h2>
          <p className="results-desc">{t.resultsSummary(recallScore, session.recallQuestions.length)}</p>

          <div className="results-summary-list">
            {session.recallQuestions.map(q => {
              const currentVal = recallAnswers[q.id] || ''
              const ok = isMatch(currentVal, q.acceptableVariants)
              return (
                <div key={q.id} className={`result-row ${ok ? 'ok' : 'miss'}`}>
                  <span className={`result-mark ${ok ? 'ok' : 'miss'}`}>{ok ? '✓' : '✗'}</span>
                  <span className="result-word">{q.correctWord}</span>
                  {!ok && (
                    <span className="result-your">
                      → {currentVal ? t.resultsEntered(currentVal) : t.resultsSkipped}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <div className="results-actions">
            <button ref={restartBtnRef} type="button" className="btn-primary" onClick={onRestart}>
              <span>{t.resultsNewBtn}</span>
              <kbd className="kbd-badge cta">↵</kbd>
            </button>
            <button type="button" className="btn-ghost" onClick={onRetryRecall}>
              {t.resultsRetryRecallBtn}
            </button>
            {missedWords.length > 0 && (
              <button
                type="button"
                className="btn-ghost warn"
                onClick={() => onPracticeMissed(missedWords)}
              >
                {t.resultsPracticeMissedBtn(missedWords.length)}
              </button>
            )}
          </div>

          <div className="results-export-row">
            {session.text && (
              <button
                type="button"
                className={`btn-util-chip ${showPassage ? 'active' : ''}`}
                onClick={() => setShowPassage(s => !s)}
                aria-expanded={showPassage}
              >
                {showPassage ? (t.resultsHideContextBtn || 'Hide passage') : (t.resultsShowContextBtn || 'Context highlights')}
              </button>
            )}
            <button type="button" className="btn-util-chip" onClick={handleShare}>
              {copiedKind === 'share' ? t.shareCopiedBtn : t.shareLessonBtn}
            </button>
            <button type="button" className="btn-util-chip" onClick={() => downloadAnkiTsv(session)}>
              ↓ {t.exportAnkiBtn}
            </button>
            <button type="button" className="btn-util-chip" onClick={handleCopyMd}>
              {copiedKind === 'md' ? t.mdCopiedBtn : t.copyMdBtn}
            </button>
          </div>

          {showPassage && session.text && (
            <div className="results-passage-box anim-blur-fade">
              <p className="results-passage-text">{highlightedPassage}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
