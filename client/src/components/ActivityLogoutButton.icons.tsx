const stroke = { stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function ExitIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 7l5 5-5 5" {...stroke} />
      <path d="M19 12H9" {...stroke} />
      <path d="M9 5H6a2 2 0 00-2 2v10a2 2 0 002 2h3" {...stroke} />
    </svg>
  );
}

export function WorkerAreaIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 11l8-7 8 7" {...stroke} />
      <path d="M6 9.5V20h12V9.5" {...stroke} />
      <path d="M10 20v-5h4v5" {...stroke} />
    </svg>
  );
}
