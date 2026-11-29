import { useEffect, useRef, useState } from 'react'

export function Step2Collocations({
  t,
  session,
  hidePrepositions,
  revealedPreps,
  onToggleHidePrepositions,
  onToggleCardPrep,
}) {
  const [speakingIndex, setSpeakingIndex] = useState(null)
  const voicesRef = useRef([])
  const speakDelayTimerRef = useRef(null)
  const safetyTimerRef = useRef(null)
  const speakTokenRef = useRef(0)
  const activeUtteranceRef = useRef(null)

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

  // Warm up SpeechSynthesis voices on mount and on voiceschanged (fixes Chrome/Edge Windows cold-start)
  useEffect(() => {
    if (!canSpeak) return undefined
    const synth = window.speechSynthesis

    const warmUpVoices = () => {
      try {
        voicesRef.current = synth.getVoices() || []
      } catch {
        voicesRef.current = []
      }
    }

    warmUpVoices()
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', warmUpVoices)
    }

    return () => {
      speakTokenRef.current += 1
      clearTimeout(speakDelayTimerRef.current)
      clearTimeout(safetyTimerRef.current)
      activeUtteranceRef.current = null
      if (typeof synth.removeEventListener === 'function') {
        synth.removeEventListener('voiceschanged', warmUpVoices)
      }
      try {
        synth.cancel()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [canSpeak])

  const speakChunk = (text, idx) => {
    if (!canSpeak || !text) return
    const synth = window.speechSynthesis
    const token = ++speakTokenRef.current

    clearTimeout(speakDelayTimerRef.current)
    clearTimeout(safetyTimerRef.current)
    setSpeakingIndex(idx)

    try {
      synth.cancel()
    } catch {
      // Ignore speech synthesis errors on restricted environments
    }

    speakDelayTimerRef.current = setTimeout(() => {
      if (speakTokenRef.current !== token) return
      try {
        const utter = new SpeechSynthesisUtterance(text)
        activeUtteranceRef.current = utter

        const voices = voicesRef.current.length ? voicesRef.current : (synth.getVoices() || [])
        const enVoice =
          voices.find(v => /^en[-_]GB/i.test(v.lang)) ||
          voices.find(v => /^en[-_]US/i.test(v.lang)) ||
          voices.find(v => /^en/i.test(v.lang))
        if (enVoice) utter.voice = enVoice
        utter.lang = enVoice?.lang || 'en-GB'
        utter.rate = 0.95

        const resetSpeaking = () => {
          if (speakTokenRef.current !== token) return
          clearTimeout(safetyTimerRef.current)
          activeUtteranceRef.current = null
          setSpeakingIndex(null)
        }

        utter.onend = resetSpeaking
        utter.onerror = resetSpeaking

        // Safety fallback timer in case Chromium/Edge fails to dispatch onend
        const safetyMs = Math.max(3000, Math.min(8500, text.length * 140 + 2000))
        safetyTimerRef.current = setTimeout(resetSpeaking, safetyMs)

        synth.resume()
        synth.speak(utter)
      } catch {
        if (speakTokenRef.current === token) {
          setSpeakingIndex(null)
        }
      }
    }, 45)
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
            const isSpeaking = speakingIndex === idx

            return (
              <div
                key={col.id}
                className={`collocation-card-compact anim-stagger ${isSpeaking ? 'speaking' : ''}`}
                style={{ '--stagger-idx': Math.min(idx, 10) }}
              >
                <div className="col-card-top">
                  <span className="col-chunk-text">{col.chunk}</span>
                  <div className="col-card-badges">
                    {canSpeak && (
                      <button
                        type="button"
                        className={`col-speak-btn ${isSpeaking ? 'speaking' : ''}`}
                        onClick={() => speakChunk(col.chunk, idx)}
                        title={t.step2ListenTip}
                        aria-label={t.step2ListenTip}
                        aria-pressed={isSpeaking}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                          <path className="speak-wave wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                          <path className="speak-wave wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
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
