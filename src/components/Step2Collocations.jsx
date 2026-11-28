export function Step2Collocations({
  t,
  session,
  hidePrepositions,
  revealedPreps,
  onToggleHidePrepositions,
  onToggleCardPrep,
}) {
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  const speakChunk = (text) => {
    if (!canSpeak) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'en-GB'
      utter.rate = 0.95
      window.speechSynthesis.speak(utter)
    } catch {
      // Ignore speech synthesis errors on restricted environments
    }
  }

  return (
    <div className="step2-container">
      <div className="step2-top-bar">
        <div className="step2-header-info">
          <span className="column-label">{t.step2Header}</span>
          <span className="step2-subcount">{t.step2Count(session.collocations.length)}</span>
        </div>
        <div className="step2-drill-control">
          <button
            type="button"
            className={`btn-drill-toggle ${hidePrepositions ? 'active' : ''}`}
            onClick={onToggleHidePrepositions}
          >
            <span>{hidePrepositions ? t.step2ShowPreps : t.step2HidePreps}</span>
            <kbd className="kbd-badge">Space</kbd>
          </button>
        </div>
      </div>

      <div className="step2-scroll-wrapper">
        <div className="step2-collocations-grid">
          {session.collocations.map((col, idx) => {
            const isHidden = hidePrepositions && !revealedPreps[col.id]

            return (
              <div
                key={col.id}
                className="collocation-card-compact anim-stagger"
                style={{ '--stagger-idx': Math.min(idx, 10) }}
              >
                <div className="col-card-top">
                  <span className="col-chunk-text">{col.chunk}</span>
                  <div className="col-card-badges">
                    {canSpeak && (
                      <button
                        type="button"
                        className="col-speak-btn"
                        onClick={() => speakChunk(col.chunk)}
                        title={t.step2ListenTip}
                        aria-label={t.step2ListenTip}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        </svg>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`col-prep-pill ${isHidden ? 'drill-hidden' : 'drill-revealed'}`}
                      onClick={() => onToggleCardPrep(col.id)}
                      title={isHidden ? t.step2PeekTip : col.preposition}
                    >
                      {isHidden ? '?' : col.preposition}
                    </button>
                  </div>
                </div>
                <div className="col-card-translation">{col.translation}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
