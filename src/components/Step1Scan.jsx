import { useEffect, useMemo, useState } from 'react'
import { getHighlightedTextSegments, isStep1AnswerMatch } from '../utils/normalize'

export function Step1Scan({
  t,
  session,
  definitions,
  userMatches,
  passageFontSize,
  onChangeFontSize,
  focusedDefIdx,
  onFocusDef,
  onBlurDef,
  onDefChange,
  onDefKeyDown,
  step1InputsRef,
  defItemsRef,
}) {
  const [mismatchIdx, setMismatchIdx] = useState(-1)
  const [mobileIdx, setMobileIdx] = useState(0)
  const [prevFocusedIdx, setPrevFocusedIdx] = useState(focusedDefIdx)
  const [showAllMobile, setShowAllMobile] = useState(false)
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  ))

  const displayDefs = useMemo(
    () => (Array.isArray(definitions) && definitions.length > 0 ? definitions : (session?.definitions || [])),
    [definitions, session]
  )

  if (focusedDefIdx !== prevFocusedIdx) {
    setPrevFocusedIdx(focusedDefIdx)
    if (focusedDefIdx >= 0 && focusedDefIdx < displayDefs.length) {
      setMobileIdx(focusedDefIdx)
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mql = window.matchMedia('(max-width: 767px)')
    const onChange = (e) => setIsMobile(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const safeMobileIdx = displayDefs.length > 0
    ? Math.max(0, Math.min(mobileIdx, displayDefs.length - 1))
    : 0
  const solvedCount = displayDefs.filter(def => isStep1AnswerMatch(userMatches[def.id] || '', def)).length

  const selectMobileIdx = (nextIdx) => {
    if (!displayDefs.length) return
    const wrapped = (nextIdx + displayDefs.length) % displayDefs.length
    setMobileIdx(wrapped)
    onFocusDef(wrapped)
    setTimeout(() => {
      step1InputsRef.current[wrapped]?.focus({ preventScroll: true })
    }, 20)
  }

  const renderedPassage = useMemo(() => {
    if (!session?.text) return null
    const solvedWords = session.definitions
      .filter(def => isStep1AnswerMatch(userMatches[def.id] || '', def))
      .flatMap(def => def.acceptableVariants || [def.targetWord])

    if (solvedWords.length === 0) return session.text

    const segments = getHighlightedTextSegments(session.text, solvedWords)
    return segments.map((seg, idx) => (
      seg.highlighted ? (
        <span key={idx} className="highlighted-match revealed" title="✓">
          {seg.text}
        </span>
      ) : seg.text
    ))
  }, [session, userMatches])

  const handleKeyDownWithFeedback = (e, idx, def) => {
    if (e.key === 'Enter') {
      const val = userMatches[def.id] || ''
      const isCorrect = isStep1AnswerMatch(val, def)
      if (val.trim() && !isCorrect) {
        setMismatchIdx(idx)
        setTimeout(() => setMismatchIdx(prev => (prev === idx ? -1 : prev)), 450)
      }
    }
    onDefKeyDown(e, idx, def.id)
  }

  return (
    <div className="step1-split-layout">
      {/* Left Column: Reading Passage */}
      <div className="step1-passage-column">
        <div className="column-header-bar">
          <div className="column-header-left">
            <span className="column-label">{t.step1Passage}</span>
            <span className="column-topic">{session.topic}</span>
          </div>
          <div className="font-controls">
            <button
              type="button"
              className="font-btn"
              onClick={() => onChangeFontSize(s => Math.max(15, s - 1))}
              title="A−"
            >
              A−
            </button>
            <span className="font-size-label">{passageFontSize}</span>
            <button
              type="button"
              className="font-btn"
              onClick={() => onChangeFontSize(s => Math.min(26, s + 1))}
              title="A+"
            >
              A+
            </button>
          </div>
        </div>

        {session.warnings?.missingWords?.length > 0 && (
          <div className="passage-warn-bar">
            {t.step1MissingWarn(session.warnings.missingWords)}
          </div>
        )}

        <div className="passage-scroll-body">
          <p className="reading-passage-large" style={{ fontSize: `${passageFontSize}px` }}>
            {renderedPassage}
          </p>
        </div>
      </div>

      {/* Right Column (Desktop >= 768px) or Thumb-Zone Bottom Card (Mobile < 768px) */}
      {isMobile ? (
        <div className="step1-mobile-thumb">
          <div className="step1-thumb-bar">
            <div className="step1-thumb-nav">
              <button
                type="button"
                className="step1-thumb-arrow"
                onClick={() => selectMobileIdx(safeMobileIdx - 1)}
                aria-label="Previous question"
              >
                ←
              </button>
              <span className="step1-thumb-counter">
                {String(safeMobileIdx + 1).padStart(2, '0')} / {String(displayDefs.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                className="step1-thumb-arrow"
                onClick={() => selectMobileIdx(safeMobileIdx + 1)}
                aria-label="Next question"
              >
                →
              </button>
            </div>

            <div className="step1-thumb-meta">
              <span className="step1-thumb-solved">
                {solvedCount}/{displayDefs.length} ✓
              </span>
              <button
                type="button"
                className={`btn-ghost btn-xs step1-all-btn ${showAllMobile ? 'active' : ''}`}
                onClick={() => setShowAllMobile(v => !v)}
              >
                {showAllMobile ? t.step1ActiveQuestionBtn : t.step1AllQuestionsBtn}
              </button>
            </div>
          </div>

          {showAllMobile ? (
            <div className="step1-mobile-all-list">
              {displayDefs.map((def, idx) => {
                const isCorrect = isStep1AnswerMatch(userMatches[def.id] || '', def)
                const isShaking = mismatchIdx === idx
                const isCurrent = idx === safeMobileIdx

                return (
                  <div
                    key={def.id}
                    ref={el => (defItemsRef.current[idx] = el)}
                    className={`definition-compact-item ${isCorrect ? 'matched' : ''} ${isCurrent ? 'focused' : ''} ${isShaking ? 'shake-miss' : ''}`}
                    onClick={() => setMobileIdx(idx)}
                  >
                    <div className="def-number-badge">{String(idx + 1).padStart(2, '0')}</div>
                    <p className="definition-compact-text">{def.definition}</p>
                    <div className="definition-input-row">
                      <input
                        ref={el => (step1InputsRef.current[idx] = el)}
                        type="text"
                        className={`def-input ${isCorrect ? 'correct' : ''} ${isShaking ? 'wrong' : ''}`}
                        placeholder={t.step1Placeholder}
                        value={userMatches[def.id] || ''}
                        onChange={e => onDefChange(def.id, e.target.value, idx)}
                        onKeyDown={e => handleKeyDownWithFeedback(e, idx, def)}
                        onFocus={() => {
                          setMobileIdx(idx)
                          onFocusDef(idx)
                        }}
                        onBlur={onBlurDef}
                        autoComplete="off"
                        spellCheck="false"
                        readOnly={isCorrect}
                      />
                      {isCorrect && <span className="check-mark">✓</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (() => {
            const activeDef = displayDefs[safeMobileIdx]
            if (!activeDef) return null
            const isCorrect = isStep1AnswerMatch(userMatches[activeDef.id] || '', activeDef)
            const isShaking = mismatchIdx === safeMobileIdx

            return (
              <div
                key={activeDef.id}
                className={`step1-thumb-card ${isCorrect ? 'matched' : ''} ${isShaking ? 'shake-miss' : ''}`}
              >
                <p className="step1-thumb-def">{activeDef.definition}</p>
                <div className="definition-input-row">
                  <input
                    ref={el => (step1InputsRef.current[safeMobileIdx] = el)}
                    type="text"
                    className={`def-input ${isCorrect ? 'correct' : ''} ${isShaking ? 'wrong' : ''}`}
                    placeholder={t.step1Placeholder}
                    value={userMatches[activeDef.id] || ''}
                    onChange={e => onDefChange(activeDef.id, e.target.value, safeMobileIdx)}
                    onKeyDown={e => handleKeyDownWithFeedback(e, safeMobileIdx, activeDef)}
                    onFocus={() => onFocusDef(safeMobileIdx)}
                    onBlur={onBlurDef}
                    autoComplete="off"
                    spellCheck="false"
                    readOnly={isCorrect}
                  />
                  {isCorrect && <span className="check-mark">✓</span>}
                </div>
              </div>
            )
          })()}
        </div>
      ) : (
        <div className="step1-defs-column">
          <div className="column-header-bar">
            <span className="column-label">{t.step1Defs}</span>
            <span className="column-subhint">{t.step1AutoJump}</span>
          </div>

          <div className="definitions-scroll-container">
            {displayDefs.map((def, idx) => {
              const isCorrect = isStep1AnswerMatch(userMatches[def.id] || '', def)
              const isShaking = mismatchIdx === idx

              return (
                <div
                  key={def.id}
                  ref={el => (defItemsRef.current[idx] = el)}
                  style={{ '--stagger-idx': Math.min(idx, 10) }}
                  className={`definition-compact-item anim-stagger ${isCorrect ? 'matched' : ''} ${focusedDefIdx === idx ? 'focused' : ''} ${isShaking ? 'shake-miss' : ''}`}
                >
                  <div className="def-number-badge">{String(idx + 1).padStart(2, '0')}</div>
                  <p className="definition-compact-text">{def.definition}</p>
                  <div className="definition-input-row">
                    <input
                      ref={el => (step1InputsRef.current[idx] = el)}
                      type="text"
                      className={`def-input ${isCorrect ? 'correct' : ''} ${isShaking ? 'wrong' : ''}`}
                      placeholder={t.step1Placeholder}
                      value={userMatches[def.id] || ''}
                      onChange={e => onDefChange(def.id, e.target.value, idx)}
                      onKeyDown={e => handleKeyDownWithFeedback(e, idx, def)}
                      onFocus={() => onFocusDef(idx)}
                      onBlur={onBlurDef}
                      autoComplete="off"
                      spellCheck="false"
                      readOnly={isCorrect}
                    />
                    {isCorrect && <span className="check-mark">✓</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
