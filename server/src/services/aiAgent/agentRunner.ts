import { Types, type HydratedDocument } from 'mongoose';
import { Activity, GenerationRequest, KnowledgeChunk, type IGenerationRequest } from '../../models';
import { newMediaKey } from '../../utils/mediaKeys';
import { pretranslateActivity } from '../activityPretranslate';
import { freeLease, keepLeased, leaseEnd, leaseExpired } from '../leases';
import { putMedia } from '../mediaStore';
import { illustrates, imagePrompt, seriesTitles } from './illustrations';
import { checkActivity, checkNote, type StationRewrite } from './activityCheck';
import {
  ANALYZE_SCHEMA,
  PLAN_SCHEMA,
  STATION_DESCRIPTION_FIELD,
  STATION_TITLE_FIELD,
  analyzePrompt,
  evidenceFull,
  evidencePreview,
  planPrompt,
  researchSystem,
  writePrompt,
  writeSchema,
  type AnalyzeResult,
} from './agentPrompts';
import { noDocuments, removeDocuments, saveDraftActivity } from './draftBuilder';
import { generate, generateImage, IMAGE_PRICE_USD, IncompleteAnswer, LOW_THINKING, parseJson, RESEARCH_MODEL, USD_TO_ILS, type FunctionDeclaration, type GeminiContent, type GeminiPart, type GenerateOptions, type GenerateResult } from './gemini';
import { readyDocuments, WHOLE_BANK_WORD_LIMIT } from './knowledgeBank';
import { resultGaps } from './resultGaps';
import { htmlToText, publicUrl, readPublicSite } from './siteReader';
import { cleanContent, crossStationDuplicates, describeProblems, needsSources, sourcedContent, tidyStation, validateStation, type Problem } from './stationFormats';
import { decodeText } from './textDecoding';
import {
  RUNNING_STATUSES,
  STATION_KINDS,
  type AgentLimits,
  type CoverageStatus,
  type DraftActivity,
  type DraftStation,
  type Evidence,
  type GenerationPlan,
  type PlannedActivity,
  type PlannedStation,
  type StationKind,
  type TopicCoverage,
} from './types';
import { searchChunks } from './vectorSearch';

const MAX_REWRITES = 2;
const SEARCH_LIMIT = 6;
const INSTRUCTION_PASSAGES = 3;
const MAX_WEB_SEARCHES = 5;
const MAX_URLS_IN_PROMPT = 3;
const MAX_SITE_BYTES = 2 * 1024 * 1024;
const SITE_TEXT_CHARS = 15_000;
const MAX_RESEARCH_TURNS = 12;
const BASE_ACTIONS = 24;
const BASE_MINUTES = 10;
const COST_CAP_USD = Number(process.env.AI_AGENT_COST_CAP_ILS || 5) / USD_TO_ILS;
const SAVABLE_STATUSES = ['ready', 'stopped'];

export function limitsFor(stations: number): AgentLimits {
  return {
    maxActions: BASE_ACTIONS + stations * (MAX_REWRITES + 1),
    maxCostUsd: COST_CAP_USD,
    maxMinutes: BASE_MINUTES + Math.ceil(stations / 2),
  };
}

export function writingReserve(stations: number): number {
  return stations * (MAX_REWRITES + 1) + 2;
}

type RequestDoc = HydratedDocument<IGenerationRequest>;

function stationTotal(req: RequestDoc): number {
  const planned = req.plan?.activities.reduce((sum, a) => sum + a.stations.length, 0) ?? 0;
  return Math.max(planned, req.settings.stationCount * req.settings.activityCount);
}

export class LimitReached extends Error {
  constructor(readonly reason: 'actions' | 'cost' | 'time') {
    super(`limit_${reason}`);
  }
}

export class RequestError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

class RunContext {
  private readonly startedAt = Date.now();
  private saves: Promise<unknown> = Promise.resolve();

  constructor(readonly req: RequestDoc, readonly limits: AgentLimits) {}

  remainingActions(): number {
    return this.limits.maxActions - this.req.actions;
  }

  overBudget(extraUsd: number): boolean {
    return this.req.costUsd + extraUsd > this.limits.maxCostUsd || Date.now() - this.startedAt > this.limits.maxMinutes * 60_000;
  }

  checkLimits(): void {
    if (this.req.actions >= this.limits.maxActions) throw new LimitReached('actions');
    if (this.req.costUsd >= this.limits.maxCostUsd) throw new LimitReached('cost');
    if (Date.now() - this.startedAt > this.limits.maxMinutes * 60_000) throw new LimitReached('time');
  }

  save(...paths: string[]): Promise<void> {
    const saved = this.saves.then(() => {
      for (const path of paths) this.req.markModified(path);
      return this.req.save();
    });
    this.saves = saved.catch(() => undefined);
    return saved.then(() => undefined);
  }

  async record(step: string, message: string, costUsd: number, countsAsAction = true): Promise<void> {
    if (countsAsAction) this.req.actions += 1;
    this.req.costUsd += costUsd;
    this.req.log.push({ at: new Date(), step, message, costUsd });
    await this.save('log', 'actions', 'costUsd');
  }

  async progress(step: string, current?: number, total?: number): Promise<void> {
    this.req.progress = { step, ...(current !== undefined && { current }), ...(total !== undefined && { total }) };
    await this.save('progress');
  }

  addEvidence(item: Omit<Evidence, 'id'>): Evidence {
    const existing = this.req.evidence.find((e) => (item.kind === 'bank'
      ? e.kind === 'bank' && e.documentId === item.documentId && e.text === item.text
      : e.url === item.url && e.text === item.text));
    if (existing) return existing;
    const prefix = item.kind === 'bank' ? 'P' : item.kind === 'web' ? 'W' : 'U';
    const id = `${prefix}${this.req.evidence.filter((e) => e.id.startsWith(prefix)).length + 1}`;
    const evidence: Evidence = { id, ...item };
    this.req.evidence.push(evidence);
    this.req.markModified('evidence');
    return evidence;
  }
}

function urlsInText(text: string): string[] {
  return [...new Set(text.match(/https:\/\/[^\s"'<>]+/g) ?? [])].slice(0, MAX_URLS_IN_PROMPT);
}

async function companyResults(req: RequestDoc) {
  if (!req.organizationId) return [];
  try {
    return (await resultGaps(String(req.organizationId), null, req.settings.language)).topics;
  } catch (err) {
    console.error('[aiAgent] company results for the analysis failed', String(req._id), err);
    return [];
  }
}

async function analyze(ctx: RunContext): Promise<AnalyzeResult> {
  ctx.checkLimits();
  await ctx.progress('analyzing');
  const { req } = ctx;
  const result = await generate({
    ...LOW_THINKING,
    contents: [{ role: 'user', parts: [{ text: analyzePrompt(req.mode, req.prompt, req.settings, await companyResults(req)) }] }],
    jsonSchema: ANALYZE_SCHEMA,
    temperature: 0.2,
  });
  const parsed = parseJson<AnalyzeResult>(result.text);
  if (!parsed || !Array.isArray(parsed.topics) || parsed.topics.length === 0) throw new RequestError('analyze_failed');
  const analysis: AnalyzeResult = {
    title: String(parsed.title || '').trim(),
    topics: parsed.topics.map((t) => String(t).trim()).filter(Boolean).slice(0, 10),
    audience: String(parsed.audience || req.settings.audience || '').trim(),
    learnerLevel: String(parsed.learnerLevel || '').trim(),
  };
  req.topics = analysis.topics;
  req.analysis = { title: analysis.title, audience: analysis.audience, learnerLevel: analysis.learnerLevel };
  req.markModified('analysis');
  await ctx.record('analyze', `נושאים: ${analysis.topics.join(', ')}`, result.costUsd);
  return analysis;
}

async function readUrlEvidence(ctx: RunContext, url: string): Promise<Evidence | null> {
  if (!publicUrl(url)) return null;
  try {
    const site = await readPublicSite(url, MAX_SITE_BYTES);
    if (!/text\/(html|plain)/i.test(site.contentType)) return null;
    const text = htmlToText(decodeText(site.body, { contentType: site.contentType, html: /text\/html/i.test(site.contentType) }), SITE_TEXT_CHARS);
    if (text.length < 40) return null;
    return ctx.addEvidence({ kind: 'url', url, title: url, text });
  } catch {
    return null;
  }
}

interface ResearchState {
  allowedUrls: Set<string>;
  finished: { topic: string; evidenceIds: string[]; note?: string }[] | null;
}

function finishTool(topics: string[]): FunctionDeclaration {
  return {
    name: 'finish_research',
    description: 'End the research. For every topic, list the evidence ids that really teach it (empty if none).',
    parameters: {
      type: 'object',
      properties: {
        topics: {
          type: 'array',
          items: {
            type: 'object',
            properties: { topic: { type: 'string', enum: topics }, evidenceIds: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } },
            required: ['topic', 'evidenceIds'],
          },
        },
      },
      required: ['topics'],
    },
  };
}

function finishedTopics(args: Record<string, unknown>): NonNullable<ResearchState['finished']> {
  const topics = Array.isArray(args.topics) ? args.topics as { topic?: unknown; evidenceIds?: unknown; note?: unknown }[] : [];
  return topics.map((t) => ({
    topic: String(t.topic ?? ''),
    evidenceIds: Array.isArray(t.evidenceIds) ? t.evidenceIds.map(String) : [],
    note: t.note ? String(t.note) : undefined,
  }));
}

function researchTools(topics: string[], wholeBank: boolean, hasLinks: boolean): FunctionDeclaration[] {
  const tools: FunctionDeclaration[] = [];
  if (!wholeBank) {
    tools.push({
      name: 'search_bank',
      description: 'Semantic search in the allowed knowledge bank documents. Returns the closest passages with ids.',
      parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    });
  }
  tools.push({
    name: 'read_document',
    description: 'Read consecutive passages of one document, to continue a passage that was cut.',
    parameters: {
      type: 'object',
      properties: { documentId: { type: 'string' }, fromIndex: { type: 'integer' }, count: { type: 'integer' } },
      required: ['documentId', 'fromIndex'],
    },
  });
  if (hasLinks) {
    tools.push({
      name: 'read_url',
      description: 'Read the text of a link that appeared in the request.',
      parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
    });
  }
  tools.push(finishTool(topics));
  return tools;
}

function chunkEvidence(ctx: RunContext, chunk: { documentId: string; text: string; page: number | null; heading: string }, titles: Map<string, string>): Evidence {
  return ctx.addEvidence({ kind: 'bank', documentId: chunk.documentId, documentTitle: titles.get(chunk.documentId), page: chunk.page, heading: chunk.heading, text: chunk.text });
}

async function runTool(ctx: RunContext, state: ResearchState, call: { name: string; args: Record<string, unknown> }, titles: Map<string, string>): Promise<Record<string, unknown>> {
  const { req } = ctx;
  const allowedDocs = [...titles.keys()];
  if (call.name === 'search_bank') {
    const query = String(call.args.query ?? '').slice(0, 300);
    const { chunks, costUsd } = await searchChunks({ bankKey: req.bankKey, documentIds: allowedDocs, query, limit: SEARCH_LIMIT });
    const found = chunks.map((c) => chunkEvidence(ctx, c, titles));
    await ctx.record('search_bank', `חיפוש בבנק: ${query}`, costUsd);
    return { passages: found.map(evidenceFull) };
  }
  if (call.name === 'read_document') {
    const documentId = String(call.args.documentId ?? '');
    if (!allowedDocs.includes(documentId)) return { error: 'This document is not allowed for this request.' };
    const fromIndex = Math.max(0, Number(call.args.fromIndex) || 0);
    const count = Math.min(4, Math.max(1, Number(call.args.count) || 2));
    const chunks = await KnowledgeChunk.find({ documentId: new Types.ObjectId(documentId), index: { $gte: fromIndex, $lt: fromIndex + count } }, { embedding: 0 }).sort({ index: 1 }).lean();
    const found = chunks.map((c) => chunkEvidence(ctx, { documentId, text: c.text, page: c.page, heading: c.heading }, titles));
    await ctx.record('read_document', `קריאת מסמך: ${titles.get(documentId) ?? documentId}`, 0);
    return { passages: found.map(evidenceFull) };
  }
  if (call.name === 'read_url') {
    const url = String(call.args.url ?? '');
    if (!state.allowedUrls.has(url)) return { error: 'Only links from the request can be read.' };
    const evidence = await readUrlEvidence(ctx, url);
    await ctx.record('read_url', `קריאת אתר: ${url}`, 0);
    return evidence ? { passages: [evidenceFull(evidence)] } : { error: 'The page could not be read.' };
  }
  return { error: `Unknown tool ${call.name}` };
}

async function webSearchEvidence(ctx: RunContext, topic: string): Promise<Evidence | null> {
  const { req } = ctx;
  const language = req.settings.language === 'he' ? 'Hebrew' : 'English';
  let result: GenerateResult;
  try {
    result = await generate({
      contents: [{
        role: 'user',
        parts: [{ text: `Search the web and give the key facts about "${topic}", in the context of this request: ${req.prompt}\nAnswer in ${language}, factual and specific, up to 250 words.` }],
      }],
      googleSearch: true,
      temperature: 0.2,
    });
  } catch (err) {
    if (!(err instanceof IncompleteAnswer)) throw err;
    await ctx.record('web_search', `חיפוש באינטרנט לא הושלם: ${topic} (${err.finishReason})`, err.costUsd);
    return null;
  }
  const sources = result.sources.slice(0, 4);
  await ctx.record('web_search', `חיפוש באינטרנט: ${topic}`, result.costUsd);
  if (!result.text.trim() || sources.length === 0) return null;
  return ctx.addEvidence({ kind: 'web', url: sources[0].url, title: sources.map((src) => src.title).join(', '), text: result.text.trim() });
}

export function webTargets(coverage: TopicCoverage[], level: string): string[] {
  if (level === 'off') return [];
  const missing = coverage.filter((c) => c.status === 'missing').map((c) => c.topic);
  const covered = coverage.filter((c) => c.status !== 'missing').map((c) => c.topic);
  return (level === 'gaps' ? missing : [...missing, ...covered]).slice(0, MAX_WEB_SEARCHES);
}

async function webPhase(ctx: RunContext, reserveActions: number): Promise<void> {
  const { req } = ctx;
  for (const topic of webTargets(req.coverage, req.settings.webSearch)) {
    if (ctx.remainingActions() <= reserveActions) break;
    ctx.checkLimits();
    const evidence = await webSearchEvidence(ctx, topic);
    if (!evidence) continue;
    const entry = req.coverage.find((c) => c.topic === topic);
    if (!entry) continue;
    entry.evidenceIds.push(evidence.id);
    entry.status = entry.status === 'missing' || entry.status === 'web' ? 'web' : 'partly_web';
  }
  req.markModified('coverage');
  await req.save();
}

function topicKey(topic: string): string {
  return topic.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function coverageFrom(topics: string[], finished: ResearchState['finished'], evidence: Evidence[], searchHits: Map<string, string[]> = new Map()): TopicCoverage[] {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  return topics.map((topic) => {
    const entry = finished?.find((f) => topicKey(f.topic) === topicKey(topic));
    const ids = (entry ? entry.evidenceIds : searchHits.get(topic) ?? []).filter((id) => byId.has(id));
    const kinds = new Set(ids.map((id) => byId.get(id)?.kind === 'bank' ? 'bank' : 'web'));
    const status: CoverageStatus = ids.length === 0 ? 'missing' : kinds.has('bank') && kinds.has('web') ? 'partly_web' : kinds.has('bank') ? 'covered' : 'web';
    return { topic, status, evidenceIds: ids, ...(entry?.note && { note: entry.note }) };
  });
}

type ResearchModel = Pick<GenerateOptions, 'model' | 'thinkingLevel'>;

interface ResearchTask {
  topics: string[];
  titles: Map<string, string>;
  allowedUrls: Set<string>;
  wholeBank: boolean;
  searchHits: Map<string, string[]>;
  outOfBudget: () => boolean;
}

async function closeResearch(ctx: RunContext, model: ResearchModel, state: ResearchState, contents: GeminiContent[], topics: string[]): Promise<void> {
  const nudge: GeminiPart = { text: 'Stop researching now. Call finish_research with the evidence ids for every topic.' };
  const last = contents[contents.length - 1];
  if (last?.role === 'user') last.parts.push(nudge);
  else contents.push({ role: 'user', parts: [nudge] });
  ctx.checkLimits();
  try {
    const result = await generate({ ...model, system: researchSystem(), contents, tools: [finishTool(topics)], requiredFunction: 'finish_research', temperature: 0.2 });
    await ctx.record('research', 'סיכום מחקר', result.costUsd);
    const call = result.functionCalls.find((c) => c.name === 'finish_research');
    if (call) state.finished = finishedTopics(call.args);
  } catch (err) {
    if (err instanceof LimitReached) throw err;
    console.error('[aiAgent] closing the research failed, using the search hits', err);
  }
}

async function mapTopics(ctx: RunContext, model: ResearchModel, task: ResearchTask): Promise<TopicCoverage[]> {
  const { req } = ctx;
  const { topics, titles, allowedUrls, wholeBank, outOfBudget } = task;
  const state: ResearchState = { allowedUrls, finished: null };
  const contents: GeminiContent[] = [{
    role: 'user',
    parts: [{
      text: [
        `Request: ${req.prompt}`,
        `Topics to cover:\n${topics.map((t) => `- ${t}`).join('\n')}`,
        `Allowed documents: ${[...titles.entries()].map(([id, title]) => `${title} (id ${id})`).join('; ') || 'none'}`,
        allowedUrls.size ? `Links from the request: ${[...allowedUrls].join(', ')}` : '',
        'Evidence so far:',
        ...req.evidence.map(wholeBank ? evidenceFull : evidencePreview),
      ].filter(Boolean).join('\n'),
    }],
  }];
  const tools = researchTools(topics, wholeBank, allowedUrls.size > 0);
  let turns = 0;
  while (!state.finished && turns < MAX_RESEARCH_TURNS && !outOfBudget()) {
    ctx.checkLimits();
    turns += 1;
    let result: GenerateResult;
    try {
      result = await generate({ ...model, system: researchSystem(), contents, tools, temperature: 0.2 });
    } catch (err) {
      if (!(err instanceof IncompleteAnswer)) throw err;
      await ctx.record('research', `המחקר נעצר: ${err.finishReason}`, err.costUsd);
      break;
    }
    await ctx.record('research', result.functionCalls.length ? `החלטה: ${result.functionCalls.map((c) => c.name).join(', ')}` : 'סיכום מחקר', result.costUsd);
    if (result.content.parts.length > 0) contents.push(result.content);
    if (result.functionCalls.length === 0) break;
    const responses: GeminiPart[] = [];
    for (const call of result.functionCalls) {
      if (call.name === 'finish_research') {
        state.finished = finishedTopics(call.args);
        responses.push({ functionResponse: { name: call.name, response: { ok: true } } });
      } else if (outOfBudget()) {
        responses.push({ functionResponse: { name: call.name, response: { error: 'The research budget is used up. Call finish_research now.' } } });
      } else {
        ctx.checkLimits();
        responses.push({ functionResponse: { name: call.name, response: await runTool(ctx, state, call, titles) } });
      }
    }
    contents.push({ role: 'user', parts: responses });
  }
  if (!state.finished) await closeResearch(ctx, model, state, contents, topics);
  return coverageFrom(topics, state.finished, req.evidence, task.searchHits);
}

async function research(ctx: RunContext, analysis: AnalyzeResult, reserveActions: number): Promise<void> {
  const { req } = ctx;
  await ctx.progress('searching');
  req.status = 'searching';
  const docs = await readyDocuments(req.bankKey, req.settings.documentIds);
  const titles = new Map(docs.map((d) => [String(d._id), d.title]));
  const totalWords = docs.reduce((sum, d) => sum + (d.wordCount ?? 0), 0);
  const wholeBank = docs.length > 0 && totalWords <= WHOLE_BANK_WORD_LIMIT;
  const allowedUrls = new Set(urlsInText(req.prompt));
  const searchHits = new Map<string, string[]>();
  const researchReserve = reserveActions + (req.settings.webSearch === 'off' ? 0 : MAX_WEB_SEARCHES);
  const outOfBudget = () => ctx.remainingActions() <= researchReserve;

  for (const url of allowedUrls) await readUrlEvidence(ctx, url);

  if (wholeBank) {
    const chunks = await KnowledgeChunk.find({ documentId: { $in: docs.map((d) => d._id) } }, { embedding: 0 }).sort({ documentId: 1, index: 1 }).lean();
    for (const c of chunks) chunkEvidence(ctx, { documentId: String(c.documentId), text: c.text, page: c.page, heading: c.heading }, titles);
    await ctx.record('read_bank', `הבנק קטן, נקרא במלואו: ${docs.length} מסמכים`, 0);
  } else if (docs.length > 0) {
    let cost = 0;
    for (const topic of analysis.topics) {
      const { chunks, costUsd } = await searchChunks({ bankKey: req.bankKey, documentIds: [...titles.keys()], query: topic, limit: SEARCH_LIMIT });
      cost += costUsd;
      searchHits.set(topic, chunks.slice(0, 3).map((c) => chunkEvidence(ctx, c, titles).id));
    }
    await ctx.record('search_bank', `חיפוש בבנק לכל ${analysis.topics.length} הנושאים`, cost);
  }

  const task: ResearchTask = { topics: analysis.topics, titles, allowedUrls, wholeBank, searchHits, outOfBudget };
  const nothingFound = () => req.coverage.every((c) => c.status === 'missing');
  req.coverage = coverageFrom(analysis.topics, null, []);
  if (req.evidence.length > 0) {
    req.coverage = await mapTopics(ctx, { model: RESEARCH_MODEL }, task);
    if (nothingFound() && !outOfBudget()) {
      await ctx.record('research_again', 'לא נמצא חומר לאף נושא, מחפשים שוב עם המודל החזק', 0, false);
      req.coverage = await mapTopics(ctx, LOW_THINKING, task);
    }
  }
  req.markModified('coverage');
  await req.save();
  await webPhase(ctx, reserveActions);
}

export function sanitizePlan(raw: GenerationPlan | null, input: { stationCount: number; activityCount: number; manualKinds: StationKind[]; evidenceIds: Set<string>; mode: string; coverage?: TopicCoverage[] }): GenerationPlan {
  const covered = (input.coverage ?? [])
    .map((c) => ({ topic: c.topic, evidenceIds: c.evidenceIds.filter((id) => input.evidenceIds.has(id)) }))
    .filter((c) => c.evidenceIds.length > 0);
  const manualStation = (kind: StationKind, planned: PlannedStation | undefined, index: number): PlannedStation => {
    if (planned && (planned.evidenceIds.length > 0 || !needsSources(kind))) return { ...planned, kind };
    const fallback = covered.length > 0 ? covered[index % covered.length] : undefined;
    return {
      kind,
      title: planned?.title ?? '',
      teaches: planned?.teaches || fallback?.topic || '',
      topic: planned?.topic || fallback?.topic || '',
      evidenceIds: fallback?.evidenceIds ?? [],
    };
  };
  const activities = (raw?.activities ?? []).slice(0, input.activityCount).map((activity) => {
    let stations: PlannedStation[] = (activity.stations ?? []).map((s) => ({
      kind: (STATION_KINDS as readonly string[]).includes(s.kind) ? s.kind : 'trivia',
      title: String(s.title ?? '').trim(),
      teaches: String(s.teaches ?? '').trim(),
      topic: String(s.topic ?? '').trim(),
      evidenceIds: (Array.isArray(s.evidenceIds) ? s.evidenceIds : []).map(String).filter((id) => input.evidenceIds.has(id)),
    }));
    if (input.mode === 'manual' && input.manualKinds.length > 0) {
      stations = input.manualKinds.map((kind, i) => manualStation(kind, stations[i], i));
    }
    stations = stations.filter((s) => !needsSources(s.kind) || s.evidenceIds.length > 0).slice(0, input.stationCount);
    return { title: String(activity.title ?? '').trim(), intro: String(activity.intro ?? '').trim(), outro: String(activity.outro ?? '').trim(), stations };
  }).filter((a) => a.stations.length > 0);
  return { activities, notes: String(raw?.notes ?? '').trim() };
}

async function plan(ctx: RunContext, analysis: AnalyzeResult): Promise<GenerationPlan> {
  ctx.checkLimits();
  const { req } = ctx;
  await ctx.progress('planning');
  const result = await generate({
    ...LOW_THINKING,
    contents: [{ role: 'user', parts: [{ text: planPrompt({ mode: req.mode, prompt: req.prompt, settings: req.settings, analysis, coverage: req.coverage, evidence: req.evidence }) }] }],
    jsonSchema: PLAN_SCHEMA,
    temperature: 0.5,
  });
  const planned = sanitizePlan(parseJson<GenerationPlan>(result.text), {
    stationCount: req.settings.stationCount,
    activityCount: req.settings.activityCount,
    manualKinds: req.settings.manualKinds,
    evidenceIds: new Set(req.evidence.map((e) => e.id)),
    mode: req.mode,
    coverage: req.coverage,
  });
  if (planned.activities.length === 0) throw new RequestError('no_material');
  for (const activity of planned.activities) if (!activity.title) activity.title = analysis.title;
  req.plan = planned;
  req.markModified('plan');
  await ctx.record('plan', `תוכנית: ${planned.activities.map((a) => `${a.title} (${a.stations.length} תחנות)`).join(', ')}`, result.costUsd);
  return planned;
}

function analysisOf(req: RequestDoc): AnalyzeResult {
  return {
    title: req.analysis?.title || req.plan?.activities[0]?.title || '',
    topics: req.topics,
    audience: req.analysis?.audience || req.settings.audience || '',
    learnerLevel: req.analysis?.learnerLevel ?? '',
  };
}

export async function writeStation(ctx: RunContext, activityTitle: string, station: PlannedStation, otherStations: PlannedStation[], extraInstruction?: string): Promise<DraftStation> {
  const { req } = ctx;
  const allowed = new Set(station.evidenceIds);
  const passages = req.evidence.filter((e) => allowed.has(e.id));
  let best: DraftStation | null = null;
  let previousProblems: string | undefined;
  for (let attempt = 1; attempt <= MAX_REWRITES + 1; attempt += 1) {
    ctx.checkLimits();
    const result = await generate({
      ...LOW_THINKING,
      contents: [{ role: 'user', parts: [{ text: writePrompt({ settings: req.settings, analysis: analysisOf(req), activityTitle, station, otherStations, passages, extraInstruction, previousProblems }) }] }],
      jsonSchema: writeSchema(station.kind),
      temperature: 0.6,
    });
    const parsed = cleanContent(parseJson<Record<string, unknown>>(result.text) ?? {});
    const { [STATION_TITLE_FIELD]: title, [STATION_DESCRIPTION_FIELD]: description, ...fields } = parsed;
    const content = Object.keys(fields).length === 0 ? fields : tidyStation(station.kind, fields);
    const problems: Problem[] = Object.keys(content).length === 0 ? [{ code: 'empty' }] : validateStation(station.kind, content, allowed);
    const draft: DraftStation = {
      kind: station.kind,
      title: String(title ?? station.title).trim() || station.title,
      description: String(description ?? '').trim(),
      content,
      evidenceIds: station.evidenceIds,
      problems: problems.map((p) => describeProblems([p])),
      attempts: attempt,
    };
    await ctx.record('write', `${station.kind}: ${draft.title}${problems.length ? ` (בעיות: ${problems.length})` : ''}`, result.costUsd);
    if (!best || draft.problems.length < best.problems.length) best = draft;
    if (problems.length === 0) break;
    previousProblems = describeProblems(problems);
  }
  return best as DraftStation;
}

export interface WrittenPlan {
  activities: PlannedActivity[];
  drafts: DraftActivity[];
  dropped: PlannedStation[];
}

export function keepWritten(activities: PlannedActivity[], written: (DraftStation | undefined)[][]): WrittenPlan {
  const dropped: PlannedStation[] = [];
  const kept = activities.map((activity, ai) => {
    const pairs = activity.stations.map((station, si) => ({ station, draft: written[ai]?.[si] }));
    dropped.push(...pairs.filter((pair) => !pair.draft).map((pair) => pair.station));
    const done = pairs.filter((pair): pair is { station: PlannedStation; draft: DraftStation } => pair.draft !== undefined);
    return {
      planned: { ...activity, stations: done.map((pair) => pair.station) },
      draft: { title: activity.title, intro: activity.intro, outro: activity.outro, stations: done.map((pair) => pair.draft) },
    };
  }).filter((item) => item.planned.stations.length > 0);
  return { activities: kept.map((item) => item.planned), drafts: kept.map((item) => item.draft), dropped };
}

async function writeAll(ctx: RunContext): Promise<void> {
  const { req } = ctx;
  if (!req.plan) throw new RequestError('no_plan');
  const plan = req.plan;
  req.status = 'writing';
  const total = plan.activities.reduce((sum, a) => sum + a.stations.length, 0);
  let done = 0;
  req.drafts = plan.activities.map((a) => ({ title: a.title, intro: a.intro, outro: a.outro, stations: [] }));
  await ctx.progress('writing', 0, total);
  const written: (DraftStation | undefined)[][] = plan.activities.map((a) => a.stations.map(() => undefined));
  const write = async (ai: number, si: number) => {
    const activity = plan.activities[ai];
    written[ai][si] = await writeStation(ctx, activity.title, activity.stations[si], activity.stations);
    const waiting = written[ai].indexOf(undefined);
    req.drafts[ai].stations = written[ai].slice(0, waiting < 0 ? undefined : waiting) as DraftStation[];
    done += 1;
    await ctx.save('drafts');
    await ctx.progress('writing', done, total);
  };
  const positions = plan.activities.flatMap((activity, ai) => activity.stations.map((_, si) => [ai, si] as const));
  const results = await Promise.allSettled(positions.map(([ai, si]) => write(ai, si)));
  const failures = results.flatMap((result, index) => (result.status === 'rejected' ? [{ position: positions[index], reason: result.reason as unknown }] : []));
  let limit = failures.map((failure) => failure.reason).find((reason): reason is LimitReached => reason instanceof LimitReached);
  for (const { position: [ai, si], reason } of limit ? [] : failures) {
    console.error('[aiAgent] a station failed, writing it once more', String(req._id), reason);
    try {
      await write(ai, si);
    } catch (err) {
      if (err instanceof LimitReached) {
        limit = err;
        break;
      }
      console.error('[aiAgent] a station failed twice and is left out', String(req._id), err);
    }
  }
  const kept = keepWritten(plan.activities, written);
  if (kept.drafts.length === 0) throw limit ?? failures[0]?.reason ?? new RequestError('no_material');
  if (kept.dropped.length > 0) {
    req.plan = { ...plan, activities: kept.activities };
    req.markModified('plan');
    if (!limit) await ctx.record('station_dropped', `תחנות שלא נכתבו והושמטו: ${kept.dropped.map((station) => station.title || station.kind).join(', ')}`, 0, false);
  }
  req.drafts = kept.drafts;
  req.markModified('drafts');
  if (limit) throw limit;
}

async function checkStations(ctx: RunContext, activityIndex: number, rewritten?: number[]): Promise<StationRewrite[]> {
  const { req } = ctx;
  const draft = req.drafts[activityIndex];
  if (ctx.remainingActions() <= 0 || ctx.overBudget(0)) {
    await ctx.record('check_skipped', `הגענו למגבלה, והפעילות לא נבדקה עם AI: ${draft.title}`, 0, false);
    return [];
  }
  const { checked, costUsd } = await checkActivity({ prompt: req.prompt, topics: req.topics, language: req.settings.language, evidence: req.evidence, draft, planApproved: req.settings.approvePlan, kindsChosen: req.mode === 'manual', rewritten });
  if (checked) {
    req.drafts[activityIndex] = checked.draft;
    req.markModified('drafts');
  }
  await ctx.record(checked ? 'check' : 'check_failed', `${draft.title}: ${checkNote(checked)}`, costUsd);
  return checked?.rewrites ?? [];
}

export function aimedAt(station: PlannedStation, instruction: string, kindsChosen: boolean): PlannedStation {
  const kind = station.kind === 'order' && !kindsChosen ? 'trivia' : station.kind;
  return { ...station, kind, title: '', teaches: instruction };
}

async function rewriteStations(ctx: RunContext, activityIndex: number, rewrites: StationRewrite[]): Promise<number[]> {
  const { req } = ctx;
  const { stations } = req.drafts[activityIndex];
  const planned = req.plan?.activities[activityIndex].stations ?? [];
  const kindsChosen = req.mode === 'manual';
  for (const { position, instruction } of rewrites) planned[position] = aimedAt(planned[position], instruction, kindsChosen);
  req.markModified('plan');
  const rewritten = await Promise.all(rewrites.map(async ({ position, instruction }) => {
    try {
      const station = await rewriteStation(ctx, activityIndex, position, `Write this station about the requested topic of the activity. ${instruction}`);
      if (isBlocked(station, new Set(station.evidenceIds))) return [];
      stations[position] = station;
      return [position];
    } catch (err) {
      console.error('[aiAgent] a station that needs a rewrite stays as written', String(req._id), err);
      return [];
    }
  }));
  req.markModified('drafts');
  await ctx.record('check_rewrite', `תחנות שנכתבו מחדש אחרי הבדיקה: ${rewritten.flat().length} מתוך ${rewrites.length}`, 0, false);
  return rewritten.flat();
}

async function checkAll(ctx: RunContext): Promise<void> {
  const { req } = ctx;
  req.status = 'checking';
  await ctx.progress('checking');
  await Promise.all(req.drafts.map(async (_, index) => {
    const rewrites = await checkStations(ctx, index);
    const rewritten = rewrites.length > 0 ? await rewriteStations(ctx, index, rewrites) : [];
    if (rewritten.length > 0) await checkStations(ctx, index, rewritten);
  }));
  for (const draft of req.drafts) {
    for (const index of crossStationDuplicates(draft.stations)) {
      draft.stations[index].problems.push('duplicate: a question repeats another station');
    }
  }
  req.markModified('drafts');
}

async function stationImage(station: DraftStation, activityTitle: string): Promise<string> {
  const image = await generateImage(imagePrompt(station, activityTitle));
  const extension = image.mimeType.includes('jpeg') ? 'jpg' : image.mimeType.includes('webp') ? 'webp' : 'png';
  const stored = await putMedia(newMediaKey('yooz/ai-images', `station.${extension}`, extension), image.bytes, image.mimeType);
  return stored.url;
}

async function illustrate(ctx: RunContext): Promise<void> {
  const { req } = ctx;
  if (!req.settings.images) return;
  const targets = req.drafts.flatMap((draft) => draft.stations.filter((station) => illustrates(station) && !station.imageUrl).map((station) => ({ draft, station })));
  for (const [index, target] of targets.entries()) {
    if (ctx.overBudget(IMAGE_PRICE_USD)) {
      await ctx.record('images', 'הגענו לתקרת העלות או הזמן, ולא כל התחנות קיבלו תמונה', 0, false);
      break;
    }
    await ctx.progress('images', index + 1, targets.length);
    try {
      target.station.imageUrl = await stationImage(target.station, target.draft.title);
      req.markModified('drafts');
      await ctx.record('image', `תמונה: ${target.station.title}`, IMAGE_PRICE_USD, false);
    } catch (err) {
      console.error('[aiAgent] image failed', String(req._id), err);
      await ctx.record('image_failed', `לא נוצרה תמונה ל${target.station.title}`, 0, false);
    }
  }
}

async function addEnglish(activityIds: Types.ObjectId[]): Promise<void> {
  for (const id of activityIds) {
    try {
      await Activity.updateOne({ _id: id }, { $addToSet: { languages: 'en' } });
      await pretranslateActivity(String(id), ['en']);
    } catch (err) {
      console.error('[aiAgent] English version failed', String(id), err);
    }
  }
}

async function finishRun(req: RequestDoc, outcome: { status: 'ready' | 'awaiting_plan' | 'stopped' | 'failed'; stopReason?: string; error?: string }): Promise<void> {
  req.status = outcome.status;
  req.stopReason = outcome.stopReason;
  req.error = outcome.error;
  req.progress = { step: outcome.status };
  req.markModified('progress');
  if (outcome.status !== 'awaiting_plan') req.finishedAt = new Date();
  await req.save();
}

async function runBody(req: RequestDoc, body: (ctx: RunContext) => Promise<'ready' | 'awaiting_plan'>): Promise<void> {
  const ctx = new RunContext(req, limitsFor(stationTotal(req)));
  try {
    const status = await body(ctx);
    await finishRun(req, { status });
  } catch (err) {
    if (err instanceof LimitReached) {
      await ctx.record('limit', `נעצר במגבלה: ${err.reason}`, 0, false).catch(() => undefined);
      await finishRun(req, { status: 'stopped', stopReason: err.reason });
    } else {
      console.error('[aiAgent] request failed', String(req._id), err);
      await finishRun(req, { status: 'failed', error: err instanceof RequestError ? err.code : 'ai_failed' });
    }
  }
}

function claimRequest(requestId: string, filter: Record<string, unknown> = {}): Promise<RequestDoc | null> {
  const now = new Date();
  return GenerationRequest.findOneAndUpdate({ $and: [{ _id: requestId, ...filter }, freeLease(now)] }, { $set: { leaseUntil: leaseEnd(now) } }, { new: true });
}

async function whileClaimed<T>(requestId: Types.ObjectId, work: () => Promise<T>): Promise<T> {
  const stop = keepLeased((until) => GenerationRequest.updateOne({ _id: requestId }, { $set: { leaseUntil: until } }));
  try {
    return await work();
  } finally {
    stop();
    await GenerationRequest.updateOne({ _id: requestId }, { $unset: { leaseUntil: 1 } }).catch((err) => console.error('[aiAgent] releasing a request failed', String(requestId), err));
  }
}

async function guarded(requestId: string, body: (ctx: RunContext) => Promise<'ready' | 'awaiting_plan'>): Promise<void> {
  try {
    const req = await claimRequest(requestId, { status: { $in: RUNNING_STATUSES } });
    if (req) await whileClaimed(req._id, () => runBody(req, body));
  } catch (err) {
    console.error('[aiAgent] request could not be finished', requestId, err);
    await GenerationRequest.updateOne(
      { _id: requestId, status: { $in: RUNNING_STATUSES } },
      { $set: { status: 'failed', error: 'ai_failed', finishedAt: new Date() } },
    ).catch(() => undefined);
  }
}

async function buildDrafts(ctx: RunContext): Promise<'ready'> {
  await writeAll(ctx);
  await checkAll(ctx);
  await illustrate(ctx);
  return 'ready';
}

export function runRequest(requestId: string): Promise<void> {
  return guarded(requestId, async (ctx) => {
    ctx.req.startedAt = new Date();
    const analysis = await analyze(ctx);
    await research(ctx, analysis, writingReserve(stationTotal(ctx.req)));
    await plan(ctx, analysis);
    return ctx.req.settings.approvePlan ? 'awaiting_plan' : buildDrafts(ctx);
  });
}

export function startRequest(requestId: string): void {
  void runRequest(requestId);
}

export function continueAfterPlan(requestId: string): void {
  void guarded(requestId, buildDrafts);
}

async function withLock<T>(requestId: string, work: () => Promise<T>): Promise<T> {
  const req = await claimRequest(requestId);
  if (!req) throw new RequestError((await GenerationRequest.exists({ _id: requestId })) ? 'busy' : 'not_found');
  return whileClaimed(req._id, work);
}

export function withExtraEvidence(station: PlannedStation, evidenceIds: string[]): PlannedStation {
  const added = [...new Set(evidenceIds)].filter((id) => !station.evidenceIds.includes(id));
  return added.length ? { ...station, evidenceIds: [...station.evidenceIds, ...added] } : station;
}

async function instructionEvidence(ctx: RunContext, instruction: string): Promise<string[]> {
  const { req } = ctx;
  const docs = await readyDocuments(req.bankKey, req.settings.documentIds);
  if (docs.length === 0) return [];
  const titles = new Map(docs.map((d) => [String(d._id), d.title]));
  const { chunks, costUsd } = await searchChunks({ bankKey: req.bankKey, documentIds: [...titles.keys()], query: instruction, limit: INSTRUCTION_PASSAGES });
  await ctx.record('search_bank', `חיפוש בבנק לפי ההוראה: ${instruction.slice(0, 80)}`, costUsd);
  return chunks.map((c) => chunkEvidence(ctx, c, titles).id);
}

async function rewriteStation(ctx: RunContext, activityIndex: number, stationIndex: number, instruction: string): Promise<DraftStation> {
  const { req } = ctx;
  if (!req.plan) throw new RequestError('no_plan');
  const { stations } = req.plan.activities[activityIndex];
  const planned = stations[stationIndex];
  const topicEvidence = req.coverage.find((c) => c.topic === planned.topic)?.evidenceIds ?? [];
  const station = instruction ? withExtraEvidence(planned, [...topicEvidence, ...(await instructionEvidence(ctx, instruction))]) : planned;
  const draft = await writeStation(ctx, req.drafts[activityIndex].title, station, stations.filter((_, i) => i !== stationIndex), instruction || undefined);
  if (station !== planned) {
    stations[stationIndex] = station;
    req.markModified('plan');
  }
  return draft;
}

export function regenerateStation(requestId: string, activityIndex: number, stationIndex: number, instruction?: string): Promise<DraftStation> {
  return withLock(requestId, async () => {
    const req = await GenerationRequest.findById(requestId);
    if (!req) throw new RequestError('not_found');
    if (req.saving || !SAVABLE_STATUSES.includes(req.status)) throw new RequestError('busy');
    const draftActivity = req.drafts[activityIndex];
    if (!req.plan?.activities[activityIndex]?.stations[stationIndex] || !draftActivity?.stations[stationIndex]) throw new RequestError('not_found');
    const limits = limitsFor(1);
    const ctx = new RunContext(req, { ...limits, maxActions: req.actions + MAX_REWRITES + 2, maxCostUsd: req.costUsd + limits.maxCostUsd / 4 });
    const draft = await rewriteStation(ctx, activityIndex, stationIndex, instruction?.trim().slice(0, 500) ?? '');
    const previousImage = draftActivity.stations[stationIndex].imageUrl;
    if (previousImage) draft.imageUrl = previousImage;
    draftActivity.stations[stationIndex] = draft;
    req.markModified('drafts');
    await req.save();
    return draft;
  });
}

const MANUAL_COST_HEADROOM = 1.25;

export function changeStationImage(requestId: string, activityIndex: number, stationIndex: number, action: 'remove' | 'regenerate'): Promise<DraftStation> {
  return withLock(requestId, async () => {
    const req = await GenerationRequest.findById(requestId);
    if (!req) throw new RequestError('not_found');
    if (req.saving || !SAVABLE_STATUSES.includes(req.status)) throw new RequestError('busy');
    const draftActivity = req.drafts[activityIndex];
    const station = draftActivity?.stations[stationIndex];
    if (!station) throw new RequestError('not_found');
    if (action === 'remove') {
      delete station.imageUrl;
    } else {
      if (!illustrates(station)) throw new RequestError('not_supported');
      if (req.costUsd + IMAGE_PRICE_USD > limitsFor(1).maxCostUsd * MANUAL_COST_HEADROOM) throw new RequestError('cost');
      station.imageUrl = await stationImage(station, draftActivity.title);
      req.costUsd += IMAGE_PRICE_USD;
      req.log.push({ at: new Date(), step: 'image', message: `תמונה חדשה: ${station.title}`, costUsd: IMAGE_PRICE_USD });
      req.markModified('log');
    }
    req.markModified('drafts');
    await req.save();
    return station;
  });
}

const BLOCKING_PROBLEMS = ['count', 'answers_count', 'one_correct', 'empty', 'answer_format', 'both_values'];

export function blockingProblems(drafts: DraftActivity[], evidenceIds: Set<string>): string[] {
  const found: string[] = [];
  drafts.forEach((activity, ai) => activity.stations.forEach((station, si) => {
    const problems = validateStation(station.kind, station.content, evidenceIds).filter((p) => BLOCKING_PROBLEMS.includes(p.code));
    if (problems.length > 0) found.push(`${ai + 1}.${si + 1}: ${describeProblems(problems)}`);
  }));
  return found;
}

function isBlocked(station: DraftStation, evidenceIds: Set<string>): boolean {
  return validateStation(station.kind, station.content, evidenceIds).some((p) => BLOCKING_PROBLEMS.includes(p.code));
}

function publishedUnreviewed(station: DraftStation, evidenceIds: Set<string>): DraftStation | null {
  const content = sourcedContent(station.kind, station.content, evidenceIds);
  if (!content) return null;
  const sourced = { ...station, content };
  return isBlocked(sourced, evidenceIds) ? null : sourced;
}

export function withoutBlockingStations(drafts: DraftActivity[], evidenceIds: Set<string>): DraftActivity[] {
  return drafts.map((activity) => ({
    ...activity,
    stations: activity.stations.flatMap((station) => publishedUnreviewed(station, evidenceIds) ?? []),
  }));
}

async function claimForSaving(requestId: string): Promise<RequestDoc> {
  const req = await GenerationRequest.findOneAndUpdate(
    { _id: requestId, status: { $in: SAVABLE_STATUSES }, saving: { $ne: true } },
    { $set: { saving: true } },
    { new: true },
  );
  if (req) return req;
  const exists = await GenerationRequest.exists({ _id: requestId });
  throw new RequestError(exists ? 'not_ready' : 'not_found');
}

export function saveRequest(requestId: string, drafts?: DraftActivity[], ownerEmail?: string): Promise<Types.ObjectId[]> {
  return withLock(requestId, async () => {
    const req = await claimForSaving(requestId);
    const created = noDocuments();
    try {
      const edited = (drafts ?? req.drafts).filter((d) => d.stations.length > 0);
      const finalDrafts = req.settings.series ? seriesTitles(edited, req.settings.language) : edited;
      const problems = blockingProblems(finalDrafts, new Set(req.evidence.map((e) => e.id)));
      if (problems.length > 0) throw new RequestError(`invalid_stations: ${problems.join(' | ')}`);
      const ids: Types.ObjectId[] = [];
      for (const draft of finalDrafts) {
        ids.push(await saveDraftActivity(draft, ownerEmail ?? req.requestedByEmail, req.settings.language, created, req.organizationId));
      }
      req.drafts = finalDrafts;
      req.markModified('drafts');
      req.activityIds = ids;
      req.status = 'saved';
      req.saving = false;
      await req.save();
      if (req.settings.englishVersion && req.settings.language === 'he') void addEnglish(ids);
      return ids;
    } catch (err) {
      await removeDocuments(created).catch((cleanupErr) => console.error('[aiAgent] could not remove a partial save', requestId, cleanupErr));
      await GenerationRequest.updateOne({ _id: requestId }, { $set: { saving: false } });
      throw err;
    }
  });
}

export async function recoverInterruptedRequests(now = new Date()): Promise<number> {
  const busy = await GenerationRequest.find({ $or: [{ status: { $in: RUNNING_STATUSES } }, { saving: true }] }, { status: 1, saving: 1, leaseUntil: 1, updatedAt: 1 }).lean();
  let failed = 0;
  for (const row of busy.filter((request) => leaseExpired(request, now))) {
    const untouched = { _id: row._id, leaseUntil: row.leaseUntil ?? null };
    if (RUNNING_STATUSES.includes(row.status)) {
      const result = await GenerationRequest.updateOne({ ...untouched, status: { $in: RUNNING_STATUSES } }, { $set: { status: 'failed', error: 'interrupted', finishedAt: now }, $unset: { leaseUntil: 1 } });
      failed += result.modifiedCount;
    } else await GenerationRequest.updateOne({ ...untouched, saving: true }, { $set: { saving: false } });
  }
  return failed;
}
