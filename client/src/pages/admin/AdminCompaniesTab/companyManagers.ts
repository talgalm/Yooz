const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function managerEmails(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
}

export function hasBadManagerEmail(text: string): boolean {
  return managerEmails(text).some((email) => !EMAIL_RE.test(email));
}
