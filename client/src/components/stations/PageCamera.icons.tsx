const LINE = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export function CloseIcon() {
  return (
    <svg {...LINE}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function FlipCameraIcon() {
  return (
    <svg {...LINE}>
      <path d="M4 10a8.2 8.2 0 0 1 14.5-3.2L20 8.5" />
      <path d="M20 4v4.5h-4.5" />
      <path d="M20 14a8.2 8.2 0 0 1-14.5 3.2L4 15.5" />
      <path d="M4 20v-4.5h4.5" />
    </svg>
  );
}
