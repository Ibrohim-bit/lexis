/**
 * Universal top-anchored sliding drawer with blurred backdrop and Esc close bar.
 */
export function TopDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  closeLabel = 'Close',
  zOffset = 0,
  children,
}) {
  if (!isOpen) return null

  return (
    <>
      <div
        className="top-drawer-backdrop"
        style={{ zIndex: 115 + zOffset * 10 }}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="top-drawer-wrapper"
        style={{ zIndex: 120 + zOffset * 10 }}
      >
        <section
          className="top-drawer-panel"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={e => e.stopPropagation()}
        >
          <div className="top-drawer-header">
            <div>
              <h2 className="top-drawer-title">{title}</h2>
              {subtitle && <p className="top-drawer-desc">{subtitle}</p>}
            </div>
            <button
              type="button"
              className="btn-icon-close"
              onClick={onClose}
              aria-label={closeLabel}
            >
              ✕
            </button>
          </div>

          <div className="top-drawer-body">{children}</div>

          <div className="top-drawer-footer">
            <button
              type="button"
              className="top-drawer-esc-btn"
              onClick={onClose}
            >
              <kbd className="kbd-badge">Esc</kbd>
              <span>{closeLabel}</span>
            </button>
          </div>
        </section>
      </div>
    </>
  )
}
