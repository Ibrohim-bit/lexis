import { useMemo, useState } from 'react'
import { createCombinedWordsRegex, isMatch } from '../utils/normalize'

export function Step1Scan({
  t,
  session,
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

  const renderedPassage = useMemo(() => {
    if (!session?.text) return null
    const solvedWords = session.definitions
      .filter(def => isMatch(userMatches[def.id] || '', def.acceptableVariants || def.targetWord))
      .flatMap(def => def.acceptableVariants || [def.targetWord])

    if (solvedWords.length === 0) return session.text

    const regex = createCombinedWordsRegex(solvedWords)
    if (!regex) return session.text

    const parts = session.text.split(regex)
    return parts.map((part, idx) => {
      const isSolved = solvedWords.some(w => isMatch(part, w))
      if (isSolved) {
        return (
          <span key={idx} className="highlighted-match revealed" title="✓">
            {part}
          </span>
        )
      }
      return part
    })
  }, [session, userMatches])

  const handleKeyDownWithFeedback = (e, idx, def) => {
    if (e.key === 'Enter') {
      const val = userMatches[def.id] || ''
      const isCorrect = isMatch(val, def.acceptableVariants || def.targetWord)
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
              onClick={() => onChangeFontSize(s => Math.max(14, s - 1))}
              title="A−"
            >
              A−
            </button>
            <span className="font-size-label">{passageFontSize}</span>
            <button
              type="button"
              className="font-btn"
              onClick={() => onChangeFontSize(s => Math.min(24, s + 1))}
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

      {/* Right Column: Chronological Definitions */}
      <div className="step1-defs-column">
        <div className="column-header-bar">
          <span className="column-label">{t.step1Defs}</span>
          <span className="column-subhint">{t.step1AutoJump}</span>
        </div>

        <div className="definitions-scroll-container">
          {session.definitions.map((def, idx) => {
            const isCorrect = isMatch(userMatches[def.id] || '', def.acceptableVariants || def.targetWord)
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
    </div>
  )
}
