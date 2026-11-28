import { OFFLINE_MOCK_PACKS } from '../data/cefrPacks'
import { InteractiveWalkthrough } from './InteractiveWalkthrough'

export function LandingView({
  t,
  targetLang,
  onOpenWorkspace,
  onStartOfflinePack,
}) {
  return (
    <div className="landing-page">
      <div className="landing-container">

        {/* ── SECTION 1: SPLIT-HERO ─────────────────────────────────────── */}
        <section className="hero-split-section">
          <div className="hero-copy-col">
            <div className="hero-kicker">{t.heroBadge}</div>

            <h1 className="hero-title">{t.heroTitle}</h1>
            <p className="hero-desc">{t.heroDesc}</p>

            <div className="hero-actions">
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

          <div className="hero-preview-col">
            <InteractiveWalkthrough t={t} targetLang={targetLang} />
          </div>
        </section>

        {/* ── SECTION 2: 3-STEP ELS METHODOLOGY ─────────────────────────── */}
        <section className="bento-section">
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
        </section>

        {/* ── SECTION 3: BYOK / OFFLINE / OPEN-SOURCE ARCHITECTURE ─────── */}
        <section className="arch-section">
          <div className="section-header-left">
            <span className="section-eyebrow">{t.archEyebrow}</span>
            <h2 className="section-heading">{t.archTitle}</h2>
          </div>

          <div className="arch-grid">
            {t.archCards.map(card => (
              <article key={card.tag} className="arch-card">
                <span className="cefr-tag lvl-b">{card.tag}</span>
                <h3 className="arch-card-title">{card.title}</h3>
                <p className="arch-card-desc">{card.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ── SECTION 4: MINIMALIST FOOTER ──────────────────────────────── */}
        <footer className="landing-footer">
          <div className="landing-footer-main">
            <div className="landing-footer-left">
              <div className="footer-brand-line">{t.footerOpenSource}</div>
              <p className="footer-privacy-line">{t.footerPrivacy}</p>
            </div>

            <div className="landing-footer-keys">
              <span className="footer-keys-title">{t.footerKeysTitle}:</span>
              <div className="footer-keys-list">
                {t.footerKeys.map(item => (
                  <span key={item.key} className="footer-key-item">
                    <kbd className="kbd-badge">{item.key}</kbd>
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="landing-signature-row">
            <span className="landing-signature">Made with 💓 by Ibrok</span>
          </div>
        </footer>

      </div>
    </div>
  )
}
