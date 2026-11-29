import { LogoMark } from './LogoMark'

function formatTime(secs) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0')
  const s = String(secs % 60).padStart(2, '0')
  return `${m}:${s}`
}

export function ThemeIcon({ theme }) {
  if (theme === 'dark') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

export function HeaderBar({
  t,
  view,
  currentStep,
  isFocusMode,
  onToggleFocus,
  theme,
  onToggleTheme,
  uiLang,
  onChangeUiLang,
  sessionStartTime,
  elapsed,
  session,
  step1CorrectCount,
  recallScore,
  onOpenWorkspace,
  onResetLandingSlide,
  onRequestExit,
}) {
  const isLanding = view === 'landing'
  const isActiveLesson = view === 'session' && ['STEP_1', 'STEP_2', 'STEP_3'].includes(currentStep)

  return (
    <header
      className={`app-header-bar ${isLanding ? 'header-sticky' : ''} ${isFocusMode && !isLanding ? 'header-hidden' : ''}`}
    >
      <div className="header-left">
        {isLanding ? (
          <div
            className="brand-badge-box landing-brand-static"
            onClick={() => onResetLandingSlide?.()}
          >
            <LogoMark size={30} />
            <span className="brand-title">{t.brandName}</span>
          </div>
        ) : (
          <button
            type="button"
            className="brand-badge-box"
            onClick={onRequestExit}
            title={t.brandName}
          >
            <LogoMark size={30} />
            <div className="brand-title-wrap">
              <span className="brand-title">{t.brandName}</span>
              <span className="brand-sub">{t.brandSub}</span>
            </div>
          </button>
        )}

        {!isLanding && (
          <>
            <div className="header-divider-v" />
            <div className="header-step-info">
              <span className="header-step-tag header-step-tag-desktop">{t.stepTags[currentStep] || ''}</span>
              <span className="header-step-tag header-step-tag-mobile">{t.stepLabels[currentStep] || ''}</span>
            </div>
          </>
        )}
      </div>

      {!isLanding && sessionStartTime && (
        <div className="header-center-timer">
          <span className="header-timer">{formatTime(elapsed)}</span>
        </div>
      )}

      <div className="header-right">
        {!isLanding && currentStep === 'STEP_1' && session && (
          <div className="header-score-pill">
            <span className="score-current">{step1CorrectCount}</span>
            <span className="score-sep">/</span>
            <span className="score-total">{session.definitions.length}</span>
            <span className="score-label-word"> {t.step1Solved}</span>
          </div>
        )}

        {!isLanding && currentStep === 'STEP_2' && session && (
          <div className="header-score-pill">
            <span className="score-current">{session.collocations.length}</span>
            <span className="score-label-word"> {t.stepLabels.STEP_2}</span>
          </div>
        )}

        {!isLanding && currentStep === 'STEP_3' && session && (
          <div className="header-score-pill">
            <span className="score-current">{recallScore}</span>
            <span className="score-sep">/</span>
            <span className="score-total">{session.recallQuestions.length}</span>
            <span className="score-label-word"> {t.step3Recalled}</span>
          </div>
        )}

        {isLanding && (
          <>
            <div className="header-lang-switch" role="group" aria-label="Interface language">
              <button
                type="button"
                className={`lang-chip-btn ${uiLang === 'en' ? 'active' : ''}`}
                onClick={() => onChangeUiLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-chip-btn ${uiLang === 'ru' ? 'active' : ''}`}
                onClick={() => onChangeUiLang('ru')}
              >
                RU
              </button>
            </div>

            <button
              type="button"
              className="btn-header-control icon-only"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              aria-label="Toggle theme"
            >
              <ThemeIcon theme={theme} />
            </button>

            <button
              type="button"
              className="btn-primary btn-sm-nav"
              onClick={() => onOpenWorkspace('sessions')}
            >
              <span>{t.openLexisBtn}</span>
              <span aria-hidden="true">→</span>
            </button>
          </>
        )}

        {isActiveLesson && (
          <button
            type="button"
            className="btn-header-control"
            onClick={onRequestExit}
            title={t.exitModalTitle}
          >
            <span>← {t.navExitSession}</span>
          </button>
        )}

        {!isLanding && (
          <>
            <button
              type="button"
              className="btn-header-control icon-only"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              aria-label="Toggle theme"
            >
              <ThemeIcon theme={theme} />
            </button>

            <button
              type="button"
              className="btn-header-control header-focus-btn"
              onClick={onToggleFocus}
              title={`${t.navFocus} (F)`}
            >
              <span>⛶</span>
              <kbd className="kbd-badge">F</kbd>
            </button>
          </>
        )}
      </div>
    </header>
  )
}
