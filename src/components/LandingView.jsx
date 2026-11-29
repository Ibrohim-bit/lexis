import { useCallback, useEffect, useRef, useState } from 'react'
import { OFFLINE_MOCK_PACKS } from '../data/cefrPacks'
import { InteractiveWalkthrough } from './InteractiveWalkthrough'

const TOTAL_SLIDES = 3
const WHEEL_LOCK_MS = 750
const ARCH_AUTO_MS = 3000
const ARCH_MANUAL_PAUSE_MS = 10000

export function LandingView({
  t,
  uiLang,
  targetLang,
  activeSlide,
  onChangeSlide,
  onOpenWorkspace,
  onStartOfflinePack,
}) {
  const slideRefs = useRef([])
  const wheelLockUntilRef = useRef(0)
  const wheelAccumRef = useRef(0)
  const wheelResetTimerRef = useRef(null)
  const touchStartRef = useRef(null)

  const [activeArchTab, setActiveArchTab] = useState(0)
  const [archDelayMs, setArchDelayMs] = useState(ARCH_AUTO_MS)
  const [archClickNonce, setArchClickNonce] = useState(0)
  const [isMobile, setIsMobile] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  ))

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mql = window.matchMedia('(max-width: 767px)')
    const onChange = (e) => setIsMobile(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!isMobile && activeSlide !== 2) return undefined
    const timer = setTimeout(() => {
      setActiveArchTab(prev => (prev + 1) % 3)
      setArchDelayMs(ARCH_AUTO_MS)
    }, archDelayMs)
    return () => clearTimeout(timer)
  }, [isMobile, activeSlide, activeArchTab, archDelayMs, archClickNonce])

  const handleSelectArchTab = (idx) => {
    setActiveArchTab(idx)
    setArchDelayMs(ARCH_MANUAL_PAUSE_MS)
    setArchClickNonce(n => n + 1)
  }

  const goToSlide = useCallback((nextIdx) => {
    const clamped = Math.max(0, Math.min(TOTAL_SLIDES - 1, nextIdx))
    if (clamped === activeSlide) return
    wheelLockUntilRef.current = Date.now() + WHEEL_LOCK_MS
    wheelAccumRef.current = 0
    onChangeSlide(clamped)
  }, [activeSlide, onChangeSlide])

  useEffect(() => {
    if (isMobile) return undefined
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault()
        goToSlide(activeSlide + 1)
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault()
        goToSlide(activeSlide - 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMobile, activeSlide, goToSlide])

  useEffect(() => {
    return () => clearTimeout(wheelResetTimerRef.current)
  }, [])

  const handleWheel = (e) => {
    if (isMobile) return
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    if (Math.abs(e.deltaY) < 2) return

    // Respect internal scroll on short viewports (< 680px) or mobile
    const slideEl = slideRefs.current[activeSlide]
    if (slideEl && slideEl.scrollHeight > slideEl.clientHeight + 2) {
      const atTop = slideEl.scrollTop <= 2
      const atBottom = slideEl.scrollTop + slideEl.clientHeight >= slideEl.scrollHeight - 2
      if (e.deltaY > 0 && !atBottom) return
      if (e.deltaY < 0 && !atTop) return
    }

    const now = Date.now()
    if (now < wheelLockUntilRef.current) {
      wheelAccumRef.current = 0
      return
    }

    wheelAccumRef.current += e.deltaY
    clearTimeout(wheelResetTimerRef.current)
    wheelResetTimerRef.current = setTimeout(() => {
      wheelAccumRef.current = 0
    }, 150)

    if (Math.abs(wheelAccumRef.current) >= 24) {
      const dir = wheelAccumRef.current > 0 ? 1 : -1
      goToSlide(activeSlide + dir)
    }
  }

  const handleTouchStart = (e) => {
    if (isMobile || e.touches.length !== 1) return
    touchStartRef.current = {
      y: e.touches[0].clientY,
      x: e.touches[0].clientX,
    }
  }

  const handleTouchEnd = (e) => {
    if (isMobile || !touchStartRef.current || e.changedTouches.length === 0) return
    const dy = touchStartRef.current.y - e.changedTouches[0].clientY
    const dx = touchStartRef.current.x - e.changedTouches[0].clientX
    touchStartRef.current = null

    if (Math.abs(dy) < 46 || Math.abs(dy) <= Math.abs(dx)) return

    const slideEl = slideRefs.current[activeSlide]
    if (slideEl && slideEl.scrollHeight > slideEl.clientHeight + 2) {
      const atTop = slideEl.scrollTop <= 2
      const atBottom = slideEl.scrollTop + slideEl.clientHeight >= slideEl.scrollHeight - 2
      if (dy > 0 && !atBottom) return
      if (dy < 0 && !atTop) return
    }

    goToSlide(activeSlide + (dy > 0 ? 1 : -1))
  }

  const getSlideStateClass = (idx) => {
    if (idx === activeSlide) return 'is-active'
    return idx < activeSlide ? 'is-prev' : 'is-next'
  }

  return (
    <div
      className="landing-slides-viewport"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Vertical right-edge slide indicator dots */}
      <nav className="landing-slide-dots" aria-label="Landing sections">
        {[0, 1, 2].map(idx => {
          const label = t.landingSlideLabels?.[idx] || `Slide ${idx + 1}`
          return (
            <button
              key={idx}
              type="button"
              className={`landing-dot-btn ${activeSlide === idx ? 'active' : ''}`}
              onClick={() => goToSlide(idx)}
              aria-label={label}
              aria-current={activeSlide === idx ? 'step' : undefined}
              title={label}
            />
          )
        })}
      </nav>

      {/* ── SLIDE 1: CENTERED HERO + LARGE FIXED WALKTHROUGH ──────────── */}
      <section
        ref={el => { slideRefs.current[0] = el }}
        className={`landing-slide landing-slide-hero ${getSlideStateClass(0)}`}
        aria-label={t.landingSlideLabels?.[0] || 'Overview'}
        aria-hidden={!isMobile && activeSlide !== 0}
        inert={!isMobile && activeSlide !== 0}
      >
        <div className="landing-slide-inner hero-centered-layout">
          <div className="hero-centered-copy">
            <div className="hero-kicker">{t.heroBadge}</div>
            <h1 className="hero-title hero-title-centered">{t.heroTitle}</h1>
            <p className="hero-desc hero-desc-centered">{t.heroDesc}</p>

            <div className="hero-actions hero-actions-centered">
              <button
                type="button"
                className="btn-primary btn-lg"
                onClick={() => onOpenWorkspace('sessions')}
              >
                <span>{t.heroStartBtn}</span>
                <span aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                className="btn-ghost btn-lg"
                onClick={() => onStartOfflinePack(OFFLINE_MOCK_PACKS[0])}
              >
                <span>{t.heroMockBtn}</span>
              </button>
            </div>
          </div>

          <div className="hero-walkthrough-wrap">
            <InteractiveWalkthrough t={t} targetLang={targetLang} isActive={isMobile || activeSlide === 0} />
          </div>
        </div>
      </section>

      {/* ── SLIDE 2: 3-STEP ELS METHODOLOGY ───────────────────────────── */}
      <section
        ref={el => { slideRefs.current[1] = el }}
        className={`landing-slide landing-slide-bento ${getSlideStateClass(1)}`}
        aria-label={t.landingSlideLabels?.[1] || 'ELS Method'}
        aria-hidden={!isMobile && activeSlide !== 1}
        inert={!isMobile && activeSlide !== 1}
      >
        <div className="landing-slide-inner">
          <div className="bento-section">
            <div className="section-header-left">
              <span className="section-eyebrow">{t.bentoEyebrow}</span>
              <h2 className="section-heading">{t.bentoTitle}</h2>
            </div>

            <div className="bento-grid">
              <article className="bento-card">
                <div className="bento-diagram">
                  <div className="diagram-split">
                    <div className="diagram-text-lines">
                      <span className="d-line w-90" />
                      <span className="d-line w-75 hl" />
                      <span className="d-line w-85" />
                      <span className="d-line w-60" />
                    </div>
                    <div className="diagram-def-slot">
                      <span className="d-def-label">01</span>
                      <span className="d-input-mock">mitigate ✓</span>
                    </div>
                  </div>
                </div>
                <div className="bento-meta">
                  <span className="bento-step-num">{t.bentoStep1Num}</span>
                  <h3 className="bento-title">{t.bentoStep1Title}</h3>
                  <p className="bento-desc">{t.bentoStep1Desc}</p>
                </div>
              </article>

              <article className="bento-card">
                <div className="bento-diagram">
                  <div className="diagram-chunk-card">
                    <div className="diagram-chunk-top">
                      <span className="diagram-chunk-phrase">insensible</span>
                      <span className="prep-tag">to</span>
                      <span className="diagram-speak" aria-hidden="true">♪</span>
                    </div>
                    <div className="diagram-chunk-sub">
                      {targetLang === 'ru' ? 'равнодушный к рискам' : 'indifferent to risks'}
                    </div>
                  </div>
                </div>
                <div className="bento-meta">
                  <span className="bento-step-num">{t.bentoStep2Num}</span>
                  <h3 className="bento-title">{t.bentoStep2Title}</h3>
                  <p className="bento-desc">{t.bentoStep2Desc}</p>
                </div>
              </article>

              <article className="bento-card">
                <div className="bento-diagram">
                  <div className="diagram-recall-box">
                    <span className="cefr-tag lvl-b">Blind Mode</span>
                    <div className="diagram-recall-sentence">
                      Cities must <span className="diagram-blank">curb</span> emissions.
                    </div>
                  </div>
                </div>
                <div className="bento-meta">
                  <span className="bento-step-num">{t.bentoStep3Num}</span>
                  <h3 className="bento-title">{t.bentoStep3Title}</h3>
                  <p className="bento-desc">{t.bentoStep3Desc}</p>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* ── SLIDE 3: EDITORIAL SPLIT + PORTABLE ARTIFACTS + FOOTER ───── */}
      <section
        ref={el => { slideRefs.current[2] = el }}
        className={`landing-slide landing-slide-arch ${getSlideStateClass(2)}`}
        aria-label={t.landingSlideLabels?.[2] || 'Privacy & Export'}
        aria-hidden={!isMobile && activeSlide !== 2}
        inert={!isMobile && activeSlide !== 2}
      >
        <div className="landing-slide-inner landing-arch-inner">
          <div className="arch-split-layout">
            {/* Left column (7/12): Editorial numbered breakdown + CTA */}
            <div className="arch-split-left">
              <div className="section-header-left">
                <span className="section-eyebrow">{t.archEyebrow}</span>
                <h2 className="section-heading">{t.archTitle}</h2>
              </div>

              <div className="arch-numbered-list" role="tablist" aria-label={t.archEyebrow}>
                {t.archRows.map((row, idx) => {
                  const isActiveTab = activeArchTab === idx
                  return (
                    <button
                      key={row.num}
                      type="button"
                      role="tab"
                      aria-selected={isActiveTab}
                      className={`arch-numbered-row arch-tab-row ${isActiveTab ? 'active' : ''}`}
                      onClick={() => handleSelectArchTab(idx)}
                    >
                      <span className="arch-row-num">{row.num}</span>
                      <div className="arch-row-body">
                        <h3 className="arch-row-title">{row.title}</h3>
                        <p className="arch-row-desc">{row.desc}</p>
                        <div className="arch-row-progress-track" aria-hidden="true">
                          {isActiveTab && (isMobile || activeSlide === 2) && (
                            <div
                              key={`arch-prog-${activeArchTab}-${archDelayMs}-${archClickNonce}`}
                              className="arch-row-progress-fill"
                              style={{ animationDuration: `${archDelayMs}ms` }}
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="arch-split-cta">
                <button
                  type="button"
                  className="btn-primary btn-lg"
                  onClick={() => onOpenWorkspace('sessions')}
                >
                  <span>{t.archCtaBtn}</span>
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>

            {/* Right column (5/12): Dynamic Interactive Architecture Preview Card */}
            <div className="arch-split-right">
              <div className="artifacts-card">
                <div key={activeArchTab} className="arch-preview-stage anim-blur-fade">
                  {activeArchTab === 0 && (
                    <>
                      <div className="artifacts-card-head">
                        <h3 className="artifacts-card-title">{t.archByokTitle}</h3>
                        <span className="cefr-tag lvl-a">{t.archByokBadge}</span>
                      </div>

                      <div className="arch-byok-flow">
                        <div className="arch-byok-node">
                          <span className="arch-byok-node-label">{t.archByokBrowser}</span>
                          <span className="arch-byok-node-mono">{t.archByokStorage}</span>
                        </div>
                        <div className="arch-byok-arrow" aria-hidden="true">
                          <span className="arch-byok-arrow-line" />
                          <span className="arch-byok-proto">HTTPS / BYOK →</span>
                        </div>
                        <div className="arch-byok-node accent">
                          <span className="arch-byok-node-label">{t.archByokApi}</span>
                          <span className="arch-byok-node-mono">Groq · OpenRouter · OpenAI</span>
                        </div>
                      </div>

                      <ul className="arch-byok-notes">
                        {t.archByokNotes.map((note, idx) => (
                          <li key={idx} className="arch-byok-note-item">
                            <span className="ws-key-dot ready" />
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="artifacts-local-strip">
                        <span className="ws-key-dot ready" />
                        <span className="artifacts-local-text">{t.artifactsLocalStatus}</span>
                      </div>
                    </>
                  )}

                  {activeArchTab === 1 && (
                    <>
                      <div className="artifacts-card-head">
                        <h3 className="artifacts-card-title">{t.archOfflineTitle}</h3>
                        <span className="cefr-tag lvl-b">{t.archOfflineBadge}</span>
                      </div>

                      <div className="arch-offline-grid">
                        {OFFLINE_MOCK_PACKS.slice(0, 4).map(pack => {
                          const langKey = uiLang || targetLang || 'en'
                          const packTitle = pack.title?.[langKey] || pack.title?.en || pack.badge
                          return (
                            <button
                              key={pack.id}
                              type="button"
                              className="arch-offline-pack-item"
                              onClick={() => onStartOfflinePack(pack)}
                            >
                              <div className="arch-offline-pack-top">
                                <span className="cefr-tag lvl-b">{pack.badge}</span>
                                <span className="arch-offline-pack-count">{pack.wordLevels.length}w →</span>
                              </div>
                              <span className="arch-offline-pack-title">{packTitle}</span>
                            </button>
                          )
                        })}
                      </div>

                      <div className="artifacts-local-strip arch-offline-bank-strip">
                        <span className="arch-offline-bank-text">{t.archOfflineBankNote}</span>
                        <span className="arch-offline-launch-hint">{t.archOfflineLaunchHint}</span>
                      </div>
                    </>
                  )}

                  {activeArchTab === 2 && (
                    <>
                      <div className="artifacts-card-head">
                        <h3 className="artifacts-card-title">{t.artifactsTitle}</h3>
                        <span className="cefr-tag lvl-b">{t.artifactsBadge}</span>
                      </div>

                      <div className="artifacts-block">
                        <div className="artifacts-block-label">{t.artifactsAnkiLabel}</div>
                        <div className="artifacts-anki-row">
                          <div className="artifacts-anki-cell">
                            <span className="artifacts-cell-tag">Front</span>
                            <span className="artifacts-cell-text">{t.artifactsAnkiFront}</span>
                          </div>
                          <div className="artifacts-anki-cell back">
                            <span className="artifacts-cell-tag">Back</span>
                            <span className="artifacts-cell-mono">{t.artifactsAnkiBack}</span>
                          </div>
                        </div>
                      </div>

                      <div className="artifacts-block">
                        <div className="artifacts-block-label">{t.artifactsUrlLabel}</div>
                        <div className="artifacts-url-pill">
                          <span className="artifacts-url-code">lexis-lake.vercel.app/#lesson=eJxL...</span>
                          <span className="cefr-tag lvl-c">deflate-raw</span>
                        </div>
                      </div>

                      <div className="artifacts-block">
                        <div className="artifacts-block-label">{t.artifactsMdLabel}</div>
                        <div className="artifacts-md-box">
                          <span className="artifacts-md-code">{t.artifactsMdSnippet}</span>
                        </div>
                      </div>

                      <div className="artifacts-local-strip">
                        <span className="ws-key-dot ready" />
                        <span className="artifacts-local-text">{t.artifactsLocalStatus}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <footer className="landing-footer">
            <div className="landing-footer-main">
              <div className="landing-footer-left">
                <div className="footer-links-row">
                  <a
                    href="https://github.com/Ibrohim-bit/lexis"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="footer-link"
                  >
                    {t.footerGitHub}
                  </a>
                  <span className="footer-sep" aria-hidden="true">·</span>
                  <a
                    href="https://github.com/Ibrohim-bit/lexis/releases"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="footer-link"
                  >
                    {t.footerUpdates}
                  </a>
                  <span className="footer-sep" aria-hidden="true">·</span>
                  <span className="footer-mit">{t.footerMit}</span>
                </div>
                <p className="footer-privacy-line">{t.footerPrivacy}</p>
              </div>

              <div className="landing-footer-right">
                <a
                  href="https://github.com/Ibrohim-bit"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="landing-signature"
                >
                  Made with 💓 by Ibrok
                </a>
              </div>
            </div>
          </footer>
        </div>
      </section>
    </div>
  )
}
