import { useEffect, useState } from 'react'

const CLOSE_ANIMATION_MS = 220

/**
 * Universal top-anchored sliding drawer with blurred backdrop, two-way motion, and Esc close bar.
 */
export function TopDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  closeLabel = 'Close',
  zOffset = 0,
  hasBottomDrawer = false,
  children,
}) {
  const [rendered, setRendered] = useState(isOpen)
  const [isClosing, setIsClosing] = useState(false)
  const [prevOpen, setPrevOpen] = useState(isOpen)

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen)
    if (isOpen) {
      setRendered(true)
      setIsClosing(false)
    } else if (rendered) {
      setIsClosing(true)
    }
  }

  useEffect(() => {
    if (!isClosing) return undefined
    const timer = setTimeout(() => {
      setRendered(false)
      setIsClosing(false)
    }, CLOSE_ANIMATION_MS)
    return () => clearTimeout(timer)
  }, [isClosing])

  if (!rendered) return null

  const stateClass = isClosing ? 'is-closing' : ''

  return (
    <>
      <div
        className={`top-drawer-backdrop ${stateClass}`}
        style={{ zIndex: 115 + zOffset * 10 }}
        onClick={isClosing ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        className="top-drawer-wrapper"
        style={{ zIndex: 120 + zOffset * 10 }}
      >
        <section
          className={`top-drawer-panel ${stateClass} ${hasBottomDrawer ? 'has-bottom-drawer' : ''}`}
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
              disabled={isClosing}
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
              disabled={isClosing}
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
