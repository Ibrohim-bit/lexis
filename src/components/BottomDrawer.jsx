import { useEffect, useState } from 'react'

const CLOSE_ANIMATION_MS = 220

/**
 * Paired bottom-anchored action drawer matching TopDrawer geometry and motion.
 */
export function BottomDrawer({
  isOpen,
  zOffset = 0,
  ariaLabel = 'Session actions',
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
    <div
      className="bottom-drawer-wrapper"
      style={{ zIndex: 122 + zOffset * 10 }}
    >
      <div
        className={`bottom-drawer-panel ${stateClass}`}
        role="region"
        aria-label={ariaLabel}
        onClick={e => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}
