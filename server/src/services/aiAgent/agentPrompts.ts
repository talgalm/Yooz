import { STATION_FORMATS } from './stationFormats';
import { STATION_KINDS, type Evidence, type GenerationPlan, type Language, type PlannedStation, type RequestAnalysis, type RequestMode, type RequestSettings, type StationKind, type TopicCoverage } from './types';

const LANGUAGE_NAME: Record<Language, string> = { he: 'Hebrew', en: 'English' };
const PREVIEW_CHARS = 220;
export const PASSAGE_CHARS: Record<Evidence['kind'], number> = { bank: 4000, web: 4000, url: 12_000 };
export const STATION_TITLE_FIELD = 'stationTitle';
export const STATION_DESCRIPTION_FIELD = 'stationDescription';

export const PLATFORM = [
  'YOOZ is a platform of game based activities that people play on their phones, station after station.',
  'Station kinds: trivia (multiple choice), trueFalse, order (put cards in the right order), ballGame (throw a ball at the right short answer),',
  'text (a short explanation screen), riddle (guess one key term), enteringText (type a short answer), feedback (a short form at the end),',
  'photoTask (photo missions that become a keepsake video).',
].join(' ');

export const STATION_FIT = [
  'Pick the kind of every station from the shape of its content, not for variety:',
  '- Steps, a procedure, a sequence, a timeline, a ranking, or any list that has a right order: order. Never turn an ordered list into a trivia or trueFalse question such as "what is the second step".',
  '- One fact with a single right answer among plausible wrong ones (a number, a limit, a name, a rule): trivia.',
  '- A statement that is clearly right or wrong, especially a common mistake or myth: trueFalse.',
  '- A short answer to recall, such as a value or a key word: ballGame or enteringText.',
  '- One key term recognised from a clue: riddle.',
  '- A concept that must be understood before it can be practiced: a text station right before the games on it.',
  'Before choosing, read the passages of each topic: when they list steps in a fixed sequence (numbered steps, stages, first/then), that topic gets an order station.',
  'Variety comes second: mix kinds only among stations whose content fits more than one kind.',
].join('\n');

export const WRITING_RULES = [
  'Use only facts that appear in the passages you were given. Never add facts from your own memory.',
  'Write naturally and simply for a phone screen. Short sentences.',
  'Use a plain hyphen (-), never a long dash.',
  'Plain text only: no HTML tags and no markdown such as ** or #.',
  'Do not mention the passages, the documents or the ids in the text the participant reads.',
  'Every item checks a different fact. Never ask about the same fact twice, not even in other words.',
].join('\n');

const DEPTH_RULES: Partial<Record<StationKind, string>> = {
  trivia: 'Check understanding, not memory: at least half of the questions describe a short moment at work (one sentence: what a worker sees or does) and ask what is right to do, or whether it is allowed. Such a question makes the worker apply the rule to the moment: its answers are actions or decisions, never the rule or its number said back. A moment at work has exactly one right answer under the rule, and it fits in the question length limit.',
  trueFalse: 'Check understanding, not memory: at least half of the statements describe a short moment at work as what a worker does (a worker who sees X does Y). The statement is true when the rule requires or allows that, and false when it does not. Never add a verdict to the statement itself, such as "and this is wrong" or "this follows the procedure".',
  ballGame: 'Check understanding, not memory: at least half of the questions describe a short moment at work and ask what the worker should do, use or check now; the short answers are actions, tools or values to apply, never the rule said back.',
  enteringText: 'Check understanding, not memory: describe a short moment at work and ask what the worker should do or which value applies to it.',
  order: 'Make an order round only from steps that the passages present as a sequence: numbered steps, stages, or words such as first, then, after, until. A list of conditions, requirements, checks or examples has no order: never turn it into an order round.',
};

const TOPIC_FOCUS = [
  'The topic of the activity is what the request asks the activity to be about. When the request then names the source file and lists the other subjects that file covers (for example after "שעוסק גם ב:" or "which also covers:"), that list is context only: never take a topic from it, even when a subject sounds related.',
  'Every topic you return is a part of the requested topic itself: break the requested topic into its own sub-topics as the request and the file present them.',
].join('\n');

export const ANALYZE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'A short attractive activity title' },
    topics: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10, description: 'Topics to teach, 2-6 words each' },
    audience: { type: 'string' },
    learnerLevel: { type: 'string', description: 'Language level and prior knowledge of the learners' },
  },
  required: ['title', 'topics', 'audience', 'learnerLevel'],
};

export interface AnalyzeResult extends RequestAnalysis {
  topics: string[];
}

export interface CompanyTopicResult {
  topic: string;
  tested: number;
  weak: number;
  average: number;
}

const COMPANY_RESULT_TOPICS = 15;

export function analyzePrompt(mode: RequestMode, prompt: string, settings: RequestSettings, companyResults: CompanyTopicResult[] = []): string {
  const results = companyResults.slice(0, COMPANY_RESULT_TOPICS);
  const modeLine = mode === 'gaps'
    ? 'The request describes learners and what they are missing. Break it into the topics that must be taught and the learner level.'
    : mode === 'manual'
      ? 'The request describes the subject of an activity whose station kinds were already chosen.'
      : `The request describes a subject or keywords for a new activity.\n${TOPIC_FOCUS}`;
  return [
    PLATFORM,
    modeLine,
    `Language of the activity: ${LANGUAGE_NAME[settings.language]}. Write the title and topics in that language.`,
    settings.audience ? `Audience given by the admin: ${settings.audience}` : '',
    settings.durationMinutes ? `Target duration: ${settings.durationMinutes} minutes.` : '',
    `Stations per activity: ${settings.stationCount}.`,
    results.length ? "The company's latest test results by topic: how many workers are below the pass level out of those tested, and the average score. If the request refers to what the workers are weak at, struggle with or need to refresh, take its topics from the weakest topics here. Otherwise ignore this list." : '',
    ...results.map((t) => `- ${t.topic}: ${t.weak} of ${t.tested} weak, average ${t.average}%`),
    '',
    `Request: ${prompt}`,
  ].filter(Boolean).join('\n');
}

export function evidenceLine(e: Evidence): string {
  const where = e.kind === 'bank'
    ? `${e.documentTitle ?? 'document'}${e.page ? `, page ${e.page}` : ''}${e.heading ? `, ${e.heading}` : ''}`
    : `${e.title ?? e.url ?? 'web'}`;
  return `[${e.id}] (${e.kind === 'bank' ? 'bank' : 'web'}: ${where})`;
}

export function evidencePreview(e: Evidence): string {
  return `${evidenceLine(e)} ${e.text.slice(0, PREVIEW_CHARS).replace(/\s+/g, ' ')}...`;
}

export function evidenceFull(e: Evidence): string {
  return `${evidenceLine(e)}\n${e.text.slice(0, PASSAGE_CHARS[e.kind])}`;
}

export function researchSystem(): string {
  return [
    'You are the research step of an activity building agent, working on the knowledge bank only.',
    'Goal: for every topic, find passages that really teach it. Search the bank with different phrasings and read more of a document when a passage is cut.',
    'A topic with no passage stays uncovered: the internet step after you handles it when that is allowed. Never invent coverage and never stretch a passage to a topic it does not teach.',
    'When you have enough, call finish_research with the evidence ids for each topic. Be efficient: every tool call costs time and money.',
  ].join('\n');
}

export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    activities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          intro: { type: 'string', description: 'A welcome message of 1-3 sentences shown after login, with a light story frame' },
          outro: { type: 'string', description: 'A short closing message of 1-2 sentences' },
          stations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: { type: 'string', enum: [...STATION_KINDS] },
                title: { type: 'string' },
                teaches: { type: 'string', description: 'What this station teaches or checks, one sentence' },
                topic: { type: 'string' },
                evidenceIds: { type: 'array', items: { type: 'string' } },
              },
              required: ['kind', 'title', 'teaches', 'topic', 'evidenceIds'],
            },
          },
        },
        required: ['title', 'intro', 'outro', 'stations'],
      },
    },
    notes: { type: 'string', description: 'What could not be built and why, for the admin, in plain words in the activity language. Empty if all is fine.' },
  },
  required: ['activities', 'notes'],
};

export function planPrompt(input: {
  mode: RequestMode;
  prompt: string;
  settings: RequestSettings;
  analysis: AnalyzeResult;
  coverage: TopicCoverage[];
  evidence: Evidence[];
}): string {
  const { mode, settings, analysis } = input;
  const usable = input.coverage.filter((c) => c.status !== 'missing');
  const missing = input.coverage.filter((c) => c.status === 'missing').map((c) => c.topic);
  const structure = mode === 'gaps'
    ? `Structure each activity as a lesson: start with a text station that explains, continue with practice games from easy to hard, and end with a check on the same topics.\n${STATION_FIT}`
    : mode === 'manual'
      ? `Use exactly these station kinds in this order: ${settings.manualKinds.join(', ')}.`
      : STATION_FIT;
  return [
    PLATFORM,
    `Plan ${settings.activityCount} activit${settings.activityCount === 1 ? 'y' : 'ies'} with ${settings.stationCount} stations each, in ${LANGUAGE_NAME[settings.language]}.`,
    settings.activityCount > 1 && settings.series
      ? `The activities are the ${settings.activityCount} consecutive parts of one series, in this order. Part 1 covers the basics, and every later part builds on the one before it and is a little harder. Split the topics between the parts without repeating content. The intro of each part says which part it is and what the learner already did. Do not number the parts in their titles, the system adds that.`
      : settings.activityCount > 1 ? 'The activities form a series on the same material: split the topics between them, without repeating content.' : '',
    structure,
    `Audience: ${analysis.audience}. Learner level: ${analysis.learnerLevel}.`,
    settings.durationMinutes ? `Target duration: about ${settings.durationMinutes} minutes per activity.` : '',
    'Every station except feedback and photoTask must list the evidence ids it is based on, only from the covered topics below. A station may not cover a topic that has no evidence.',
    'If the material is not enough for the requested number of stations, plan fewer and explain in notes. Do not repeat the same content to fill the count.',
    `Write the notes in ${LANGUAGE_NAME[settings.language]}, in plain words for a manager who does not know how you work. Do not copy ids or labels from these instructions, such as evidence ids or "covered" and "uncovered topics". The manager already sees the topics that were not found in the material, so do not list them again.`,
    '',
    `Request: ${input.prompt}`,
    '',
    'Covered topics and their evidence:',
    ...usable.map((c) => `- ${c.topic} [${c.status}]: ${c.evidenceIds.join(', ')}`),
    missing.length ? `Uncovered topics (do not plan stations for them): ${missing.join('; ')}` : '',
    '',
    'Evidence previews:',
    ...input.evidence.filter((e) => usable.some((c) => c.evidenceIds.includes(e.id))).map(evidencePreview),
  ].filter(Boolean).join('\n');
}

export function writeSchema(kind: StationKind): Record<string, unknown> {
  const format = STATION_FORMATS[kind];
  const props = (format.schema.properties ?? {}) as Record<string, unknown>;
  const required = (format.schema.required ?? []) as string[];
  return {
    type: 'object',
    properties: {
      [STATION_TITLE_FIELD]: { type: 'string', description: 'The station name in the station list' },
      [STATION_DESCRIPTION_FIELD]: { type: 'string', description: 'One short sentence under the station name' },
      ...props,
    },
    required: [STATION_TITLE_FIELD, STATION_DESCRIPTION_FIELD, ...required],
  };
}

export function writePrompt(input: {
  settings: RequestSettings;
  analysis: Pick<AnalyzeResult, 'audience' | 'learnerLevel'>;
  activityTitle: string;
  station: PlannedStation;
  otherStations?: PlannedStation[];
  passages: Evidence[];
  extraInstruction?: string;
  previousProblems?: string;
}): string {
  const others = (input.otherStations ?? []).filter((s) => s !== input.station);
  const format = STATION_FORMATS[input.station.kind];
  return [
    PLATFORM,
    `Write the content of one station of the activity "${input.activityTitle}" in ${LANGUAGE_NAME[input.settings.language]}.`,
    `Station kind: ${input.station.kind}. Title idea: ${input.station.title}. It teaches: ${input.station.teaches}.`,
    `Audience: ${input.analysis.audience}. Learner level: ${input.analysis.learnerLevel}. Match the wording to this level.`,
    `Items: between ${format.items.min} and ${format.items.max}.`,
    format.guidance,
    WRITING_RULES,
    DEPTH_RULES[input.station.kind] ?? '',
    others.length > 0 ? `Other stations of this activity already check these, so do not ask about their facts here:\n${others.map((s) => `- ${s.teaches}`).join('\n')}` : '',
    input.passages.length > 0 ? 'Every item must list in sourceIds the ids of the passages it is based on.' : '',
    input.extraInstruction ? `Admin instruction for this station: ${input.extraInstruction}` : '',
    input.previousProblems ? `Your previous attempt failed these checks, fix them: ${input.previousProblems}` : '',
    '',
    input.passages.length > 0 ? 'Passages:' : '',
    ...input.passages.map(evidenceFull),
  ].filter(Boolean).join('\n');
}

export function planKinds(plan: GenerationPlan): StationKind[] {
  return plan.activities.flatMap((a) => a.stations.map((s) => s.kind));
}
