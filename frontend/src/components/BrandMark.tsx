import { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export default function BrandMark({ size = 30, className }: BrandMarkProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0b2239" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id})`} />
      <path
        d="M5.5 20.2c3-3.4 5.3-5.2 6.9-5.4 1.4-.2 2.2.7 2.7 2.1.6 1.7 1.4 2.4 2.5 2.2 1.7-.3 3.3-2.1 4.9-5.2"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M5.5 24.1c3-2.4 5.3-3.6 6.9-3.5 1.4.1 2.2.8 2.7 1.9.6 1.2 1.4 1.7 2.5 1.5 1.7-.3 3.3-1.5 4.9-3.7"
        stroke="#99f6e4"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.72"
      />
      <circle cx="23.2" cy="9.6" r="2.1" fill="#5eead4" />
    </svg>
  );
}
