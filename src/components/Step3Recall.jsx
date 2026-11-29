import { isMatch } from '../utils/normalize'

export function Step3Recall({
  t,
  session,
  questions,
  recallAnswers,
  onRecallChange,
  onRecallKeyDown,
  step3InputsRef,
}) {
  const recallList = Array.isArray(questions) ? questions : session.recallQuestions

  return (
    <div className="step3-container">
      <div className="column-header-bar">
        <span className="column-label">{t.step3Header}</span>
        <span className="column-subhint">{t.step3Subhint}</span>
      </div>

      <div className="recall-scroll-list">
        {recallList.map((q, idx) => {
          const currentVal = recallAnswers[q.id] || ''
          const isCorrect = isMatch(currentVal, q.acceptableVariants)
          const isWrong = currentVal.trim().length > 0 && !isCorrect

          return (
            <div
              key={q.id}
              style={{ '--stagger-idx': Math.min(idx, 10) }}
              className={`recall-card anim-stagger ${isCorrect ? 'correct' : isWrong ? 'wrong' : ''}`}
            >
              <span className="recall-num">{String(idx + 1).padStart(2, '0')}</span>
              <div className="recall-sentence-flow">
                <span>{q.sentenceBefore}</span>
                <input
                  ref={el => (step3InputsRef.current[idx] = el)}
                  type="text"
                  className={`recall-inline-input ${isCorrect ? 'correct' : isWrong ? 'wrong' : ''}`}
                  placeholder="…"
                  value={currentVal}
                  onChange={e => onRecallChange(q.id, e.target.value, idx)}
                  onKeyDown={e => onRecallKeyDown(e, idx, q.id)}
                  autoComplete="off"
                  spellCheck="false"
                />
                <span>{q.sentenceAfter}</span>
              </div>
              {isCorrect && <span className="recall-status correct">✓</span>}
              {isWrong && <span className="recall-status wrong">✗</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
