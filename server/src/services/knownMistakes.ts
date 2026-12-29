import type { StationKind } from './aiAgent/types';

export interface CheckedContent {
  place: 'package' | 'activity';
  kinds: readonly StationKind[];
  language: string;
  withLesson?: boolean;
}

interface KnownMistake {
  rule: string;
  kinds?: StationKind[];
  place?: CheckedContent['place'];
  language?: string;
  needsLesson?: boolean;
}

const CHOICE_KINDS: StationKind[] = ['trivia', 'ballGame'];
const QUESTION_KINDS: StationKind[] = [...CHOICE_KINDS, 'enteringText'];
const GRADED_KINDS: StationKind[] = [...QUESTION_KINDS, 'trueFalse'];

const KNOWN_MISTAKES: KnownMistake[] = [
  {
    kinds: CHOICE_KINDS,
    rule: 'Two right answers. Read every wrong answer alone against the whole material: if it is also right for this question, or says nearly the same as the correct one, replace it with an answer that is clearly wrong. For example "what else must be checked?" with one required check marked correct and another required check marked wrong.',
  },
  {
    kinds: GRADED_KINDS,
    rule: 'A mark that is almost right. Solve every item from the material before you look at its mark, and count exactly what the rule counts: "two mistakes in the same detail" is not one mistake in each of two details.',
  },
  {
    rule: 'A rule that lost its condition, exception or alternative: "butyl gloves" when butyl or neoprene are allowed, "forbidden" for what is allowed in some cases, "must" for what is only allowed, "the three checks" out of a list of six.',
  },
  {
    rule: 'A limit that moved: "more than 5 years" is not "after 5 years", and 15 minutes from the approval are not 15 minutes from the delivery. Keep the number, its direction and the moment the count starts from.',
  },
  {
    rule: 'A correct answer or advice that breaks another rule of the same material, such as telling a customer something the worker is told never to say.',
  },
  {
    rule: 'An action given to the wrong person. When the material gives it to a manager, a certified worker or two people together, the text says so.',
  },
  {
    needsLesson: true,
    rule: 'An item that needs a number, a name or an abbreviation that the lesson never gives, such as the amount a rule starts from.',
  },
  {
    place: 'activity',
    kinds: GRADED_KINDS,
    rule: 'The same fact asked twice, even in other words or in another station. Leave the first item, and rewrite the later one about a different fact from the passages in its sources. This is the only case where an item changes what it tests.',
  },
  {
    kinds: QUESTION_KINDS,
    rule: 'An answer that does not answer its question. Read the two together: "when" gets a time, "what to do" gets an action in the form the question asks for, "is it" gets yes or no. An answer that repeats what the question already said is not an answer.',
  },
  {
    kinds: GRADED_KINDS,
    rule: 'A question that leaves out what is needed to answer it, such as asking what to do when no shelter is near without saying that there is an alarm.',
  },
  {
    kinds: GRADED_KINDS,
    rule: 'An item that gives away its own answer, so it is solved without knowing the material.',
  },
  {
    kinds: ['trueFalse'],
    rule: 'A statement that claims nothing that can be true or false, such as what someone wants or plans to do. It says what is allowed, required or done.',
  },
  {
    kinds: CHOICE_KINDS,
    rule: 'An answer cut so short that it is not understood alone, such as one word for a whole check.',
  },
  {
    rule: 'A professional term that was invented, or translated word by word from another language. Use the term of the material.',
  },
  {
    language: 'he',
    rule: 'Hebrew that a worker stumbles on: "רק" together with "בלבד", "נדרש חובה", "המקסימלי ביותר", "עד" together with "ומטה", "איזה" before a plural instead of "אילו", "מחסור" in interest instead of "חוסר", "במיידי" instead of "מיד", "ההערכה" (the evaluation) for a kit, a verb with the wrong preposition.',
  },
];

const FALSE_ORDER = 'An ordering round is a false order when its cards are ways to choose from, separate rules, conditions, a checklist, or things done at the same time. A numbered list of rules or checks is not a sequence. The test: does the material say that a worker who swaps two of the cards is wrong? If it does not, the round is a false order.';

function applies(mistake: KnownMistake, { place, kinds, language, withLesson }: CheckedContent): boolean {
  if (mistake.place && mistake.place !== place) return false;
  if (mistake.language && mistake.language !== language) return false;
  if (mistake.needsLesson && !withLesson) return false;
  return !mistake.kinds || mistake.kinds.some((kind) => kinds.includes(kind));
}

export function knownMistakeLines(content: CheckedContent): string[] {
  const rules = KNOWN_MISTAKES.filter((mistake) => applies(mistake, content)).map(({ rule }) => `- ${rule}`);
  return ['Earlier checks of such content missed these mistakes. Look for each of them in every item:', ...rules];
}

export function falseOrderLine(kinds: readonly StationKind[], report: string): string[] {
  return kinds.includes('order') ? [`${FALSE_ORDER} ${report}`] : [];
}

const TRANSLATION_MISTAKES = [
  'Earlier checks of translations missed these mistakes, so look for each of them:',
  '- A professional term translated by its everyday meaning or word by word. A safety harness is not a saddle, and the steel props that Israeli builders call "סלמנדרות" are not salamanders. Use the term that workers of that trade use in the language you check.',
  '- A short name or answer left in another language when the language you check has its own term.',
];

const RIDDLE_TRANSLATION_MISTAKES = [
  '- A text of a riddle that gives away its answer. Such a text has a RIDDLE ANSWER line: reword the text so that it does not say the answer or a part of it, and leave the answer as it is.',
  '- A text of a riddle that counts the words or letters of the answer, when the translated answer has another number of them. Correct the count.',
];

export function translationMistakeLines(withRiddles: boolean): string[] {
  return withRiddles ? [...TRANSLATION_MISTAKES, ...RIDDLE_TRANSLATION_MISTAKES] : TRANSLATION_MISTAKES;
}
