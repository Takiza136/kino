export function KinoLogo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        fill="#17181B"
        stroke="#2E3038"
        strokeWidth="1.5"
      />
      <path
        d="M10.5 9.5V22.5"
        stroke="#F4F4F5"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M15.2 10.6L22.8 16L15.2 21.4V10.6Z" fill="#E11D48" />
    </svg>
  );
}
