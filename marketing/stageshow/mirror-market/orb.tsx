export function FluidOrb({ size = 48 }: { size?: number }) {
  return (
    <svg
      className="mm-orb"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id="mm-disc"><circle cx="32" cy="32" r="29" /></clipPath>
        <filter id="mm-soft"><feGaussianBlur stdDeviation="2.5" /></filter>
        <radialGradient id="mm-g-v"><stop offset="0" stopColor="var(--mm-vermilion)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--mm-vermilion)" stopOpacity="0" /></radialGradient>
        <radialGradient id="mm-g-o"><stop offset="0" stopColor="var(--mm-ochre)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--mm-ochre)" stopOpacity="0" /></radialGradient>
        <radialGradient id="mm-g-t"><stop offset="0" stopColor="var(--mm-teal)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--mm-teal)" stopOpacity="0" /></radialGradient>
        <radialGradient id="mm-g-p"><stop offset="0" stopColor="var(--mm-plum)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--mm-plum)" stopOpacity="0" /></radialGradient>
      </defs>
      <circle className="mm-orb__base" cx="32" cy="32" r="29" />
      <g clipPath="url(#mm-disc)">
        <g className="mm-orb__flow" filter="url(#mm-soft)">
          <path d="M28 11 C34 7 42 11 42 19 C42 26 36 31 30 29 C24 27 22 16 28 11 Z" fill="url(#mm-g-v)" />
          <g transform="rotate(90 32 32)"><path d="M28 11 C34 7 42 11 42 19 C42 26 36 31 30 29 C24 27 22 16 28 11 Z" fill="url(#mm-g-o)" /></g>
          <g transform="rotate(180 32 32)"><path d="M28 11 C34 7 42 11 42 19 C42 26 36 31 30 29 C24 27 22 16 28 11 Z" fill="url(#mm-g-t)" /></g>
          <g transform="rotate(270 32 32)"><path d="M28 11 C34 7 42 11 42 19 C42 26 36 31 30 29 C24 27 22 16 28 11 Z" fill="url(#mm-g-p)" /></g>
        </g>
      </g>
      <circle className="mm-orb__core" cx="32" cy="32" r="7" />
      <circle className="mm-orb__ring" cx="32" cy="32" r="27.5" />
    </svg>
  )
}

