export function ExitConfirmModal({ t, isOpen, onContinue, onSaveAndExit }) {
  if (!isOpen) return null

  return (
    <div
      className="modal-backdrop"
      onClick={onContinue}
      role="dialog"
      aria-modal="true"
      aria-label={t.exitModalTitle}
    >
      <div className="modal-card modal-compact" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{t.exitModalTitle}</h2>
            <p className="modal-desc">{t.exitModalDesc}</p>
          </div>
          <button
            type="button"
            className="btn-icon-close"
            onClick={onContinue}
            aria-label={t.exitContinueBtn}
          >
            ✕
          </button>
        </div>

        <div className="modal-actions modal-actions-compact">
          <button type="button" className="btn-ghost" onClick={onSaveAndExit}>
            {t.exitSaveBtn}
          </button>
          <button type="button" className="btn-primary" onClick={onContinue}>
            {t.exitContinueBtn}
          </button>
        </div>
      </div>
    </div>
  )
}
