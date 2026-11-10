/**
 * Notched EventOS Logo Mark — front-desk design system §8.1
 */
export default function LogoMark({ size = 28, className, ...props }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 28 28"
      role="img"
      aria-label="EventOS"
      className={className}
      {...props}
    >
      <path
        d="M6 0h16a6 6 0 0 1 6 6v5.5a2.5 2.5 0 0 0 0 5V22a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z"
        fill="var(--color-ink, #0D0D0D)"
      />
      <g fill="var(--color-on-ink, #FEFDFB)">
        <rect x="8" y="7.5" width="3" height="13" />
        <rect x="8" y="7.5" width="9.5" height="3" />
        <rect x="8" y="12.5" width="7" height="3" />
        <rect x="8" y="17.5" width="9.5" height="3" />
      </g>
    </svg>
  );
}

