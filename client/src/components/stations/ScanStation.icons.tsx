export function ScanFrameCorners() {
  return (
    <svg
      viewBox="0 0 160 160"
      fill="none"
      style={{ stroke: 'var(--palette-accent, #6c5ce7)' }}
      strokeWidth="7"
      strokeLinecap="round"
      aria-hidden
      focusable="false"
    >
      <path d="M12 40V20a8 8 0 0 1 8-8h20" />
      <path d="M120 12h20a8 8 0 0 1 8 8v20" />
      <path d="M148 120v20a8 8 0 0 1-8 8h-20" />
      <path d="M40 148H20a8 8 0 0 1-8-8v-20" />
    </svg>
  );
}
