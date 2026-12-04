export const color = {
  ink: '#1D1424',
  ink2: '#52495A',
  ink3: '#736B7A',
  line: '#E5E1E9',
  soft: '#F2EFF4',
  canvas: '#F8F6FA',
  surface: '#FFFFFF',
  coral100: '#FFEBE9',
  coral500: '#E5484D',
  coral600: '#CC2E38',
  mint100: '#DBFBEA',
  mint500: '#0E9F6E',
  mint600: '#018057',
  mint700: '#026C49',
  mintLip: '#014A32',
} as const;

export const font = {
  sans: "'Rubik', sans-serif",
  display: "'Rubik One', 'Rubik', sans-serif",
} as const;

export const motion = {
  instant: '100ms',
  quick: '160ms',
  fade: '180ms',
  base: '240ms',
  standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;
