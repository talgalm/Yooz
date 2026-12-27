import type { ReactNode } from 'react';

function LineIcon({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function SendIcon() {
  return (
    <LineIcon size={20}>
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22 11 13 2 9z" />
    </LineIcon>
  );
}

export function CloseIcon() {
  return (
    <LineIcon size={18}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </LineIcon>
  );
}

export function InfoIcon() {
  return (
    <LineIcon size={19}>
      <path d="M12 17v-6" />
      <path d="M12 7h.01" />
    </LineIcon>
  );
}

export function StopReadingIcon() {
  return (
    <LineIcon size={18}>
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="m22 9-6 6" />
      <path d="m16 9 6 6" />
    </LineIcon>
  );
}

export function PersonSilhouette() {
  return (
    <svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M50 24c-12 0-20 9-20 22 0 9 4 17 10 21v7c0 4-3 6-8 8-14 4-22 13-23 38h82c-1-25-9-34-23-38-5-2-8-4-8-8v-7c6-4 10-12 10-21 0-13-8-22-20-22z"
      />
    </svg>
  );
}
