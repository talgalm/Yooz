import { ILLUSTRATED_KINDS, type DraftActivity, type DraftStation, type Language } from './types';

const PROMPT_TEXT_CHARS = 600;
const PART_MARK = /(?<!\p{L})(חלק|part)\s+\d{1,2}(?!\d)(\s+(מתוך|of)\s+\d{1,2}(?!\d))?/giu;

export function withoutPartMark(title: string): string {
  return title.replace(PART_MARK, '').replace(/\s*[-:]\s*[-:]\s*/g, ' - ').replace(/^[\s:-]+|[\s:-]+$/g, '').replace(/\s{2,}/g, ' ');
}

function firstText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(firstText).find(Boolean) ?? '';
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    return firstText(item.text ?? item.content ?? item.question ?? Object.values(item));
  }
  return '';
}

export function illustrates(station: Pick<DraftStation, 'kind'>): boolean {
  return ILLUSTRATED_KINDS.includes(station.kind);
}

export function imagePrompt(station: Pick<DraftStation, 'kind' | 'title' | 'content'>, activityTitle: string): string {
  const subject = station.kind === 'trivia'
    ? firstText((station.content.questions as unknown[] | undefined)?.[0])
    : firstText(station.content.content);
  return [
    'A clear, friendly illustration for a workplace learning activity.',
    `Topic: ${activityTitle}. Part: ${station.title}.`,
    `It shows the situation described here: ${subject.slice(0, PROMPT_TEXT_CHARS)}`,
    'Realistic people and settings, soft natural colors, one clear subject, simple background. The scene fills the whole image, edge to edge.',
    'Do not draw a phone, a tablet, a screen, an app or a frame around the scene.',
    'Do not write any text, letters, numbers, measurements, signs with words or logos in the image. Do not show the answer to a question.',
  ].join('\n');
}

export function withImage(kind: DraftStation['kind'], settings: Record<string, unknown>, imageUrl: string | undefined): Record<string, unknown> {
  if (!imageUrl) return settings;
  if (kind === 'text') return { ...settings, imageUrl };
  if (kind === 'trivia' && Array.isArray(settings.questions) && settings.questions.length > 0) {
    const [first, ...rest] = settings.questions as Record<string, unknown>[];
    return { ...settings, questions: [{ ...first, media: imageUrl }, ...rest] };
  }
  return settings;
}

export function seriesTitles(drafts: DraftActivity[], language: Language): DraftActivity[] {
  const total = drafts.length;
  if (total < 2) return drafts;
  return drafts.map((draft, index) => {
    const part = language === 'he' ? `חלק ${index + 1} מתוך ${total}` : `Part ${index + 1} of ${total}`;
    const title = withoutPartMark(draft.title.trim());
    return { ...draft, title: `${part}: ${title}`.slice(0, 100) };
  });
}
