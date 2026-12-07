export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

export type Strength = 0 | 1 | 2 | 3 | 4;

export function orgMark(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0] ?? '';
  if (first.includes('.')) return first.replace(/\./g, '');
  return [...first][0] ?? '';
}

export function passwordStrength(password: string): Strength {
  if (!password) return 0;
  if (password.length < MIN_PASSWORD) return 1;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((kind) => kind.test(password)).length;
  if (password.length >= 12 && kinds >= 3) return 4;
  if (kinds >= 2 || password.length >= 12) return 3;
  return 2;
}
