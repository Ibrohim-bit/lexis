import { useEffect, useRef, useState } from 'react'

const STAGE_DURATION_MS = 5800
const TICK_MS = 50

const INPUT_WORDS = [
  { word: 'mitigate', level: 'C1' },
  { word: 'curb', level: 'B2' },
  { word: 'viable', level: 'C1' },
]

export function InteractiveWalkthrough({ t, targetLang, isActive = true }) {
  const [stageIdx, setStageIdx] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [isPlaying, setIsPlaying] = useState(true)
  const speakTimerRef = useRef(null)

  useEffect(() => {
    if (!isPlaying || !isActive) return undefined
    const timer = setInterval(() => {
      setElapsedMs(prev => {
        if (prev + TICK_MS >= STAGE_DURATION_MS) {
          setStageIdx(s => (s + 1) % 4)
          return 0
        }
        return prev + TICK_MS
      })
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [isPlaying, isActive])

  useEffect(() => {
    return () => clearTimeout(speakTimerRef.current)
  }, [])

  const progress = isPlaying ? Math.min(1, elapsedMs / STAGE_DURATION_MS) : 1

  const handleSelectStage = (idx) => {
    setStageIdx(idx)
    setElapsedMs(0)
  }

  const speakPreview = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    try {
      clearTimeout(speakTimerRef.current)
      window.speechSynthesis.cancel()
      speakTimerRef.current = setTimeout(() => {
        try {
          const utter = new SpeechSynthesisUtterance(text)
          utter.lang = 'en-GB'
          utter.rate = 0.95
          window.speechSynthesis.resume()
          window.speechSynthesis.speak(utter)
        } catch {
          // ignore speech errors
        }
      }, 45)
    } catch {
      // ignore speech errors
    }
  }

  // Stage 1 typewriter calculations (slower pace for 5.8s stage)
  const totalChars = 8 + 4 + 6
  const typedCount = Math.floor(Math.min(1, progress * 1.55) * totalChars)
  const line1Text = 'mitigate'.slice(0, Math.min(8, typedCount))
  const line2Text = typedCount > 8 ? 'curb'.slice(0, Math.min(4, typedCount - 8)) : ''
  const line3Text = typedCount > 12 ? 'viable'.slice(0, Math.min(6, typedCount - 12)) : ''

  // Stage 2 sequential detection
  const foundCurb = progress >= 0.18
  const foundMitigate = progress >= 0.40
  const foundViable = progress >= 0.62
  const foundCount = (foundCurb ? 1 : 0) + (foundMitigate ? 1 : 0) + (foundViable ? 1 : 0)

  // Stage 3 audio pulse / active prep highlight
  const stage3PrepActive = progress >= 0.28

  // Stage 4 recall typing + retention card
  const recallTarget = 'mitigate'
  const recallTypedLen = Math.floor(Math.min(1, progress * 1.75) * recallTarget.length)
  const recallTyped = recallTarget.slice(0, recallTypedLen)
  const recallSolved = recallTypedLen >= recallTarget.length
  const showResultsBanner = progress >= 0.58

  return (
    <div className="walkthrough-frame" role="region" aria-label={t.walkEyebrow}>
      {/* Top chrome bar */}
      <div className="walkthrough-bar">
        <div className="walkthrough-bar-left">
          <span className="walkthrough-bar-label">{t.walkEyebrow}</span>
        </div>

        <div className="walkthrough-stage-tabs" role="tablist">
          {t.walkStages.map((stage, idx) => {
            const isActive = stageIdx === idx
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`walk-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleSelectStage(idx)}
              >
                <span className="walk-tab-num">{stage.num}</span>
                <span className="walk-tab-label">{stage.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          className={`walk-play-btn ${isPlaying ? 'playing' : ''}`}
          onClick={() => setIsPlaying(p => !p)}
          title={isPlaying ? t.walkPlay : t.walkPause}
        >
          {isPlaying ? '❚❚' : '▶'}
        </button>
      </div>

      {/* Indigo stage timeline progress */}
      <div className="walkthrough-progress-track">
        <div
          className="walkthrough-progress-fill"
          style={{
            width: `${((stageIdx + (isPlaying ? progress : 1)) / 4) * 100}%`,
          }}
        />
      </div>

      {/* Fixed-height animated stage body */}
      <div className="walkthrough-viewport">
        {stageIdx === 0 && (
          <div key="stage-input" className="walk-stage walk-stage-enter">
            <div className="walk-stage-kicker">{t.walkInputPrompt}</div>
            <div className="walk-input-editor">
              <div className="walk-input-lines">
                <div className="walk-input-line">
                  <span className="walk-line-num">01</span>
                  <span className="walk-typed-word">
                    {line1Text}
                    {typedCount <= 8 && isPlaying && <span className="walk-cursor" />}
                  </span>
                  {line1Text.length === 8 && (
                    <span className="cefr-tag lvl-c">{INPUT_WORDS[0].level}</span>
                  )}
                </div>
                <div className="walk-input-line">
                  <span className="walk-line-num">02</span>
                  <span className="walk-typed-word">
                    {line2Text}
                    {typedCount > 8 && typedCount <= 12 && isPlaying && <span className="walk-cursor" />}
                  </span>
                  {line2Text.length === 4 && (
                    <span className="cefr-tag lvl-b">{INPUT_WORDS[1].level}</span>
                  )}
                </div>
                <div className="walk-input-line">
                  <span className="walk-line-num">03</span>
                  <span className="walk-typed-word">
                    {line3Text}
                    {typedCount > 12 && isPlaying && <span className="walk-cursor" />}
                  </span>
                  {line3Text.length === 6 && (
                    <span className="cefr-tag lvl-c">{INPUT_WORDS[2].level}</span>
                  )}
                </div>
              </div>
            </div>
            <div className="walk-input-footer">
              <span className="walk-mono-meta">ELS · 130–190 word cohesive text</span>
              <span className="walk-action-pill">Ctrl + ↵</span>
            </div>
          </div>
        )}

        {stageIdx === 1 && (
          <div key="stage-scan" className="walk-stage walk-stage-enter">
            <div className="walk-stage-header-row">
              <span className="walk-stage-kicker">{t.walkScanLabel}</span>
              <span className="walk-scan-counter">{foundCount} / 3 {t.walkScanFound}</span>
            </div>
            <p className="walk-passage-text">
              Municipal planners face an urgent mandate to{' '}
              <mark className={`walk-hl ${foundCurb ? 'found' : 'scanning'}`}>curb</mark>{' '}
              emissions. To{' '}
              <mark className={`walk-hl ${foundMitigate ? 'found' : ''}`}>mitigate</mark>{' '}
              adverse climate risks, cities invest in{' '}
              <mark className={`walk-hl ${foundViable ? 'found' : ''}`}>viable</mark>{' '}
              transit networks.
            </p>
            <div className="walk-scan-matches">
              <div className={`walk-scan-row ${foundCurb ? 'solved' : ''}`}>
                <span className="walk-line-num">01</span>
                <span className="walk-scan-def">Restrain or keep emissions under control</span>
                <span className="walk-scan-ans">{foundCurb ? 'curb ✓' : '…'}</span>
              </div>
              <div className={`walk-scan-row ${foundMitigate ? 'solved' : ''}`}>
                <span className="walk-line-num">02</span>
                <span className="walk-scan-def">Make severe climate harm less painful</span>
                <span className="walk-scan-ans">{foundMitigate ? 'mitigate ✓' : '…'}</span>
              </div>
              <div className={`walk-scan-row ${foundViable ? 'solved' : ''}`}>
                <span className="walk-line-num">03</span>
                <span className="walk-scan-def">Capable of working successfully</span>
                <span className="walk-scan-ans">{foundViable ? 'viable ✓' : '…'}</span>
              </div>
            </div>
          </div>
        )}

        {stageIdx === 2 && (
          <div key="stage-collocations" className="walk-stage walk-stage-enter">
            <div className="walk-stage-kicker">{t.walkCollocationLabel}</div>
            <div className={`walk-chunk-card ${stage3PrepActive ? 'active' : ''}`}>
              <div className="walk-chunk-head">
                <span className="walk-chunk-phrase">
                  mitigate <span className="walk-chunk-bracket">[adverse]</span> impacts
                </span>
                <div className="walk-chunk-controls">
                  <button
                    type="button"
                    className="walk-audio-btn"
                    onClick={() => speakPreview('mitigate adverse impacts')}
                    aria-label="Listen collocation"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </svg>
                    <span className="walk-eq-bars" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </button>
                  <span className="prep-tag">C1</span>
                </div>
              </div>
              <div className="walk-chunk-trans">
                {targetLang === 'ru'
                  ? 'смягчать неблагоприятные последствия'
                  : t.walkCollocationNote}
              </div>
            </div>

            <div className="walk-chunk-secondary-list">
              <div className="walk-chunk-mini">
                <span>transition <strong className="walk-prep-inline">to</strong> renewable grids</span>
                <span className="prep-tag">to</span>
              </div>
              <div className="walk-chunk-mini">
                <span>insensible <strong className="walk-prep-inline">to</strong> systemic risk</span>
                <span className="prep-tag">to</span>
              </div>
            </div>
          </div>
        )}

        {stageIdx === 3 && (
          <div key="stage-recall" className="walk-stage walk-stage-enter">
            <div className="walk-stage-kicker">{t.walkRecallLabel}</div>
            <div className={`walk-recall-card ${recallSolved ? 'solved' : ''}`}>
              <p className="walk-recall-sentence">
                Policymakers must{' '}
                <span className={`walk-recall-blank ${recallSolved ? 'verified' : 'typing'}`}>
                  {recallTyped || '…'}
                </span>{' '}
                adverse impacts before coastal zones flood.
              </p>
              <span className={`walk-recall-badge ${recallSolved ? 'verified' : ''}`}>
                {recallSolved ? '✓ Verified' : 'Recall…'}
              </span>
            </div>

            <div className={`walk-results-strip ${showResultsBanner ? 'visible' : ''}`}>
              <div className="walk-results-left">
                <svg width="28" height="28" viewBox="0 0 36 36" className="walk-ring-svg" aria-hidden="true">
                  <circle cx="18" cy="18" r="14" className="ring-track" strokeWidth="3" fill="none" />
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    className="ring-fill success"
                    strokeWidth="3"
                    fill="none"
                    strokeDasharray="88"
                    strokeDashoffset={showResultsBanner ? '3.5' : '88'}
                  />
                </svg>
                <span className="walk-results-text">{t.walkResultsBanner}</span>
              </div>
              <span className="prep-tag">Anki .tsv</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
