/**
 * Static geometric open-page & reading lens brand mark for Lexis.
 */
export function LogoMark({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="brand-logo-svg"
      style={{ transition: 'none', transform: 'none' }}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="6" className="logo-bg" />
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="5.25" className="logo-border" strokeWidth="1" />
      <path
        d="M8 9.5C8 8.94772 8.44772 8.5 9 8.5H16.5V27.5H9C8.44772 27.5 8 27.0523 8 26.5V9.5Z"
        className="logo-page"
        strokeWidth="1.4"
      />
      <path
        d="M19.5 8.5H27C27.5523 8.5 28 8.94772 28 9.5V26.5C28 27.0523 27.5523 27.5 27 27.5H19.5V8.5Z"
        className="logo-page"
        strokeWidth="1.4"
      />
      <rect x="10.5" y="13" width="4" height="1.5" rx="0.5" className="logo-muted" />
      <rect x="10.5" y="17" width="4.5" height="2.2" rx="0.5" className="logo-accent" />
      <rect x="10.5" y="21.5" width="3.5" height="1.5" rx="0.5" className="logo-dimmed" />
      <circle cx="23.5" cy="17.5" r="3.2" className="logo-lens-ring" strokeWidth="1.4" />
      <line x1="25.8" y1="19.8" x2="27.8" y2="21.8" className="logo-accent-stroke" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
