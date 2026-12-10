export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_PATTERN = /^0\d{8,9}$/;
export const MIN_PASSWORD = 8;

export type LoginKind = 'email' | 'phone';

export function emailOf(value: string): string | null {
  const email = value.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

export function phoneOf(value: string): string | null {
  if (value.includes('@')) return null;
  let digits = value.replace(/\D/g, '').replace(/^(?:00|011)/, '');
  if (digits.startsWith('972')) digits = `0${digits.slice(3).replace(/^0+/, '')}`;
  return PHONE_PATTERN.test(digits) ? digits : null;
}

export const loginOf = (value: string): string | null => emailOf(value) ?? phoneOf(value);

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
