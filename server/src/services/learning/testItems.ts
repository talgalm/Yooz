type Fields = Record<string, unknown>;

const HELP_KEYS = new Set(['hint', 'solutionHint']);

const isFields = (value: unknown): value is Fields => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const withoutHelpKeys = (fields: Fields): Fields => Object.fromEntries(Object.entries(fields).filter(([key]) => !HELP_KEYS.has(key)));

export function withoutHelp<T extends object>(item: T): T {
  const served = 'settings' in item ? item.settings : undefined;
  if (!isFields(served)) return item;
  const settings = withoutHelpKeys(served);
  if (Array.isArray(settings.questions)) settings.questions = settings.questions.map((question) => (isFields(question) ? withoutHelpKeys(question) : question));
  return { ...item, settings: { ...settings, includeHelpers: false } };
}
