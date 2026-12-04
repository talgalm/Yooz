const WORD = /[\p{L}\p{N}]+/gu;
const MIN_WORD = 3;
const HEBREW_PREFIXES = new Set('\u05d4\u05d5\u05d1\u05dc\u05de\u05db\u05e9');

const NUMBERED_HEADING = /\s+(?=\d+\.(?:\d+\.?)*\s)/u;
const SECTION_NUMBER = /^(\d+(?:\.\d+)*)\.?\s+/u;

export interface HighlightedPassage {
  before: string[];
  match: string | null;
  section: string | null;
  after: string[];
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[^\d\s][.!?:;])\s+|\n+/u)
    .flatMap((s) => s.split(NUMBERED_HEADING))
    .map((s) => s.trim())
    .filter(Boolean);
}

function wordForms(text: string): Set<string> {
  const forms = new Set<string>();
  for (const word of text.toLowerCase().match(WORD) ?? []) {
    if (word.length < MIN_WORD) continue;
    forms.add(word);
    if (word.length > MIN_WORD + 1 && HEBREW_PREFIXES.has(word[0])) forms.add(word.slice(1));
  }
  return forms;
}

export function collectText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(collectText).join(' ');
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([key]) => key !== 'sourceIds')
      .map(([, v]) => collectText(v))
      .join(' ');
  }
  return '';
}

export function highlightPassage(passage: string, reference: string): HighlightedPassage {
  const sentences = splitSentences(passage);
  const target = wordForms(reference);
  let best = -1;
  let bestScore = 0;
  sentences.forEach((sentence, i) => {
    let score = 0;
    for (const form of wordForms(sentence)) if (target.has(form)) score += 1;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  if (best < 0) return { before: [], match: null, section: null, after: sentences };
  const numbered = sentences[best].match(SECTION_NUMBER);
  return {
    before: sentences.slice(0, best),
    match: numbered ? sentences[best].slice(numbered[0].length) : sentences[best],
    section: numbered ? numbered[1] : null,
    after: sentences.slice(best + 1),
  };
}
