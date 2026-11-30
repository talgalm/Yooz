import { Types, type HydratedDocument } from 'mongoose';
import { GenerationRequest, KnowledgeChunk, type IGenerationRequest } from '../../models';
import {
  ANALYZE_SCHEMA,
  PLAN_SCHEMA,
  analyzePrompt,
  evidenceFull,
  evidencePreview,
  planPrompt,
  researchSystem,
  writePrompt,
  writeSchema,
  type AnalyzeResult,
} from './agentPrompts';
import { saveDraftActivity } from './draftBuilder';
import { generate, parseJson, USD_TO_ILS, type FunctionDeclaration, type GeminiContent, type GeminiPart } from './gemini';
import { readyDocuments, WHOLE_BANK_WORD_LIMIT } from './knowledgeBank';
import { htmlToText, publicUrl, readPublicSite } from './siteReader';
import { cleanContent, crossStationDuplicates, describeProblems, needsSources, validateStation, type Problem } from './stationFormats';
import {
  RUNNING_STATUSES,
  STATION_KINDS,
  type AgentLimits,
  type CoverageStatus,
  type DraftActivity,
  type DraftStation,
  type Evidence,
  type GenerationPlan,
  type PlannedStation,
  type StationKind,
  type TopicCoverage,
} from './types';
import { searchChunks } from './vectorSearch';

export const DEFAULT_LIMITS: AgentLimits = {
  maxActions: 30,
  maxCostUsd: Number(process.env.AI_AGENT_COST_CAP_ILS || 5) / USD_TO_ILS,
  maxMinutes: 10,
};

const MAX_REWRITES = 2;
const SEARCH_LIMIT = 6;
const MAX_WEB_SEARCHES = 5;
const MAX_URLS_IN_PROMPT = 3;
const MAX_SITE_BYTES = 2 * 1024 * 1024;
const SITE_TEXT_CHARS = 15_000;
const MIN_RESEARCH_TURNS = 3;

type RequestDoc = HydratedDocument<IGenerationRequest>;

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

const running = new Set<string>();

class RunContext {
  private readonly startedAt = Date.now();

  constructor(readonly req: RequestDoc, readonly limits: AgentLimits) {}

  remainingActions(): number {
    return this.limits.maxActions - this.req.actions;
  }

  checkLimits(): void {
    if (this.req.actions >= this.limits.maxActions) throw new LimitReached('actions');
    if (this.req.costUsd >= this.limits.maxCostUsd) throw new LimitReached('cost');
    if (Date.now() - this.startedAt > this.limits.maxMinutes * 60_000) throw new LimitReached('time');
  }

  async record(step: string, message: string, costUsd: number, countsAsAction = true): Promise<void> {
    if (countsAsAction) this.req.actions += 1;
    this.req.costUsd += costUsd;
    this.req.log.push({ at: new Date(), step, message, costUsd });
    this.req.markModified('log');
    await this.req.save();
  }

  async progress(step: string, current?: number, total?: number): Promise<void> {
    this.req.progress = { step, ...(current !== undefined && { current }), ...(total !== undefined && { total }) };
    this.req.markModified('progress');
    await this.req.save();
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

async function analyze(ctx: RunContext): Promise<AnalyzeResult> {
  ctx.checkLimits();
  await ctx.progress('analyzing');
  const { req } = ctx;
  const result = await generate({
    contents: [{ role: 'user', parts: [{ text: analyzePrompt(req.mode, req.prompt, req.settings) }] }],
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
  await ctx.record('analyze', `נושאים: ${analysis.topics.join(', ')}`, result.costUsd);
  return analysis;
}

async function readUrlEvidence(ctx: RunContext, url: string): Promise<Evidence | null> {
  if (!publicUrl(url)) return null;
  try {
    const site = await readPublicSite(url, MAX_SITE_BYTES);
    if (!/text\/(html|plain)/i.test(site.contentType)) return null;
    const text = htmlToText(site.body.toString('utf8'), SITE_TEXT_CHARS);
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

function researchTools(wholeBank: boolean, hasLinks: boolean): FunctionDeclaration[] {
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
  tools.push({
    name: 'finish_research',
    description: 'End the research. For every topic, list the evidence ids that really teach it (empty if none).',
    parameters: {
      type: 'object',
      properties: {
        topics: {
          type: 'array',
          items: {
            type: 'object',
            properties: { topic: { type: 'string' }, evidenceIds: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } },
            required: ['topic', 'evidenceIds'],
          },
        },
      },
      required: ['topics'],
    },
  });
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
  const result = await generate({
    contents: [{
      role: 'user',
      parts: [{ text: `Search the web and give the key facts about "${topic}", in the context of this request: ${req.prompt}\nAnswer in ${language}, factual and specific, up to 250 words.` }],
    }],
    googleSearch: true,
    temperature: 0.2,
  });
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

export function coverageFrom(topics: string[], finished: ResearchState['finished'], evidence: Evidence[]): TopicCoverage[] {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  return topics.map((topic) => {
    const entry = finished?.find((f) => f.topic.trim() === topic.trim());
    const ids = (entry?.evidenceIds ?? []).filter((id) => byId.has(id));
    const kinds = new Set(ids.map((id) => byId.get(id)?.kind === 'bank' ? 'bank' : 'web'));
    const status: CoverageStatus = ids.length === 0 ? 'missing' : kinds.has('bank') && kinds.has('web') ? 'partly_web' : kinds.has('bank') ? 'covered' : 'web';
    return { topic, status, evidenceIds: ids, ...(entry?.note && { note: entry.note }) };
  });
}

async function research(ctx: RunContext, analysis: AnalyzeResult, reserveActions: number): Promise<void> {
  const { req } = ctx;
  await ctx.progress('searching');
  req.status = 'searching';
  const docs = await readyDocuments(req.bankKey, req.settings.documentIds);
  const titles = new Map(docs.map((d) => [String(d._id), d.title]));
  const totalWords = docs.reduce((sum, d) => sum + (d.wordCount ?? 0), 0);
  const wholeBank = docs.length > 0 && totalWords <= WHOLE_BANK_WORD_LIMIT;
  const state: ResearchState = { allowedUrls: new Set(urlsInText(req.prompt)), finished: null };

  for (const url of state.allowedUrls) await readUrlEvidence(ctx, url);

  if (wholeBank) {
    const chunks = await KnowledgeChunk.find({ documentId: { $in: docs.map((d) => d._id) } }, { embedding: 0 }).sort({ documentId: 1, index: 1 }).lean();
    for (const c of chunks) chunkEvidence(ctx, { documentId: String(c.documentId), text: c.text, page: c.page, heading: c.heading }, titles);
    await ctx.record('read_bank', `הבנק קטן, נקרא במלואו: ${docs.length} מסמכים`, 0);
  } else if (docs.length > 0) {
    let cost = 0;
    for (const topic of analysis.topics) {
      const { chunks, costUsd } = await searchChunks({ bankKey: req.bankKey, documentIds: [...titles.keys()], query: topic, limit: SEARCH_LIMIT });
      cost += costUsd;
      for (const c of chunks.slice(0, 3)) chunkEvidence(ctx, c, titles);
    }
    await ctx.record('search_bank', `חיפוש בבנק לכל ${analysis.topics.length} הנושאים`, cost);
  }

  if (req.evidence.length > 0) {
    const contents: GeminiContent[] = [{
      role: 'user',
      parts: [{
        text: [
          `Request: ${req.prompt}`,
          `Topics to cover:\n${analysis.topics.map((t) => `- ${t}`).join('\n')}`,
          `Allowed documents: ${[...titles.entries()].map(([id, title]) => `${title} (id ${id})`).join('; ') || 'none'}`,
          state.allowedUrls.size ? `Links from the request: ${[...state.allowedUrls].join(', ')}` : '',
          'Evidence so far:',
          ...req.evidence.map(wholeBank ? evidenceFull : evidencePreview),
        ].filter(Boolean).join('\n'),
      }],
    }];
    const tools = researchTools(wholeBank, state.allowedUrls.size > 0);
    const researchBudget = Math.max(MIN_RESEARCH_TURNS, ctx.remainingActions() - reserveActions);
    let turns = 0;
    while (!state.finished && turns < researchBudget) {
      ctx.checkLimits();
      turns += 1;
      const result = await generate({ system: researchSystem(), contents, tools, temperature: 0.2 });
      await ctx.record('research', result.functionCalls.length ? `החלטה: ${result.functionCalls.map((c) => c.name).join(', ')}` : 'סיכום מחקר', result.costUsd);
      if (result.functionCalls.length === 0) break;
      contents.push(result.content);
      const responses: GeminiPart[] = [];
      for (const call of result.functionCalls) {
        if (call.name === 'finish_research') {
          const topics = Array.isArray(call.args.topics) ? call.args.topics as { topic: string; evidenceIds: string[]; note?: string }[] : [];
          state.finished = topics.map((t) => ({ topic: String(t.topic ?? ''), evidenceIds: Array.isArray(t.evidenceIds) ? t.evidenceIds.map(String) : [], note: t.note ? String(t.note) : undefined }));
          responses.push({ functionResponse: { name: call.name, response: { ok: true } } });
        } else {
          ctx.checkLimits();
          responses.push({ functionResponse: { name: call.name, response: await runTool(ctx, state, call, titles) } });
        }
      }
      contents.push({ role: 'user', parts: responses });
    }
  }
  req.coverage = coverageFrom(analysis.topics, state.finished, req.evidence);
  req.markModified('coverage');
  await req.save();
  await webPhase(ctx, reserveActions);
}

export function sanitizePlan(raw: GenerationPlan | null, input: { stationCount: number; activityCount: number; manualKinds: StationKind[]; evidenceIds: Set<string>; mode: string }): GenerationPlan {
  const activities = (raw?.activities ?? []).slice(0, input.activityCount).map((activity) => {
    let stations: PlannedStation[] = (activity.stations ?? []).map((s) => ({
      kind: (STATION_KINDS as readonly string[]).includes(s.kind) ? s.kind : 'trivia',
      title: String(s.title ?? '').trim(),
      teaches: String(s.teaches ?? '').trim(),
      topic: String(s.topic ?? '').trim(),
      evidenceIds: (Array.isArray(s.evidenceIds) ? s.evidenceIds : []).map(String).filter((id) => input.evidenceIds.has(id)),
    }));
    if (input.mode === 'manual' && input.manualKinds.length > 0) {
      stations = input.manualKinds.map((kind, i) => ({ ...(stations[i] ?? { title: '', teaches: '', topic: '', evidenceIds: [] }), kind }));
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
  });
  if (planned.activities.length === 0) throw new RequestError('no_material');
  for (const activity of planned.activities) if (!activity.title) activity.title = analysis.title;
  req.plan = planned;
  req.markModified('plan');
  await ctx.record('plan', `תוכנית: ${planned.activities.map((a) => `${a.title} (${a.stations.length} תחנות)`).join(', ')}`, result.costUsd);
  return planned;
}

function analysisOf(req: RequestDoc): AnalyzeResult {
  return { title: req.plan?.activities[0]?.title ?? '', topics: req.topics, audience: req.settings.audience ?? '', learnerLevel: '' };
}

export async function writeStation(ctx: RunContext, activityTitle: string, station: PlannedStation, extraInstruction?: string): Promise<DraftStation> {
  const { req } = ctx;
  const allowed = new Set(station.evidenceIds);
  const passages = req.evidence.filter((e) => allowed.has(e.id));
  let best: DraftStation | null = null;
  let previousProblems: string | undefined;
  for (let attempt = 1; attempt <= MAX_REWRITES + 1; attempt += 1) {
    ctx.checkLimits();
    const result = await generate({
      contents: [{ role: 'user', parts: [{ text: writePrompt({ settings: req.settings, analysis: analysisOf(req), activityTitle, station, passages, extraInstruction, previousProblems }) }] }],
      jsonSchema: writeSchema(station.kind),
      temperature: 0.6,
    });
    const parsed = cleanContent(parseJson<Record<string, unknown>>(result.text) ?? {});
    const problems: Problem[] = Object.keys(parsed).length === 0 ? [{ code: 'empty' }] : validateStation(station.kind, parsed, allowed);
    const { title, description, ...content } = parsed;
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

async function writeAll(ctx: RunContext): Promise<void> {
  const { req } = ctx;
  if (!req.plan) throw new RequestError('no_plan');
  req.status = 'writing';
  const total = req.plan.activities.reduce((sum, a) => sum + a.stations.length, 0);
  let done = 0;
  req.drafts = req.plan.activities.map((a) => ({ title: a.title, intro: a.intro, outro: a.outro, stations: [] }));
  for (const [ai, activity] of req.plan.activities.entries()) {
    for (const station of activity.stations) {
      done += 1;
      await ctx.progress('writing', done, total);
      const draft = await writeStation(ctx, activity.title, station);
      req.drafts[ai].stations.push(draft);
      req.markModified('drafts');
      await req.save();
    }
  }
  req.status = 'checking';
  await ctx.progress('checking');
  for (const draft of req.drafts) {
    for (const index of crossStationDuplicates(draft.stations)) {
      draft.stations[index].problems.push('duplicate: a question repeats another station');
    }
  }
  req.markModified('drafts');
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

async function guarded(requestId: string, body: (ctx: RunContext) => Promise<'ready' | 'awaiting_plan'>): Promise<void> {
  if (running.has(requestId)) return;
  running.add(requestId);
  const req = await GenerationRequest.findById(requestId);
  if (!req) {
    running.delete(requestId);
    return;
  }
  const ctx = new RunContext(req, DEFAULT_LIMITS);
  try {
    const status = await body(ctx);
    await finishRun(req, { status });
  } catch (err) {
    if (err instanceof LimitReached) {
      await ctx.record('limit', `נעצר במגבלה: ${err.reason}`, 0, false).catch(() => undefined);
      await finishRun(req, { status: 'stopped', stopReason: err.reason });
    } else {
      console.error('[aiAgent] request failed', requestId, err);
      await finishRun(req, { status: 'failed', error: err instanceof RequestError ? err.code : 'ai_failed' });
    }
  } finally {
    running.delete(requestId);
  }
}

export function startRequest(requestId: string): void {
  void guarded(requestId, async (ctx) => {
    ctx.req.startedAt = new Date();
    const analysis = await analyze(ctx);
    const reserve = ctx.req.settings.stationCount * ctx.req.settings.activityCount + 2;
    await research(ctx, analysis, reserve);
    await plan(ctx, analysis);
    if (ctx.req.settings.approvePlan) return 'awaiting_plan';
    await writeAll(ctx);
    return 'ready';
  });
}

export function continueAfterPlan(requestId: string): void {
  void guarded(requestId, async (ctx) => {
    await writeAll(ctx);
    return 'ready';
  });
}

export async function regenerateStation(requestId: string, activityIndex: number, stationIndex: number, instruction?: string): Promise<DraftStation> {
  const req = await GenerationRequest.findById(requestId);
  if (!req || !req.plan) throw new RequestError('not_found');
  const planned = req.plan.activities[activityIndex]?.stations[stationIndex];
  const draftActivity = req.drafts[activityIndex];
  if (!planned || !draftActivity) throw new RequestError('not_found');
  const ctx = new RunContext(req, { ...DEFAULT_LIMITS, maxActions: req.actions + MAX_REWRITES + 1, maxCostUsd: req.costUsd + DEFAULT_LIMITS.maxCostUsd / 4 });
  const draft = await writeStation(ctx, draftActivity.title, planned, instruction?.slice(0, 500));
  draftActivity.stations[stationIndex] = draft;
  req.markModified('drafts');
  await req.save();
  return draft;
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

export async function saveRequest(requestId: string, drafts?: DraftActivity[]): Promise<Types.ObjectId[]> {
  const req = await GenerationRequest.findById(requestId);
  if (!req) throw new RequestError('not_found');
  if (req.status !== 'ready' && req.status !== 'stopped') throw new RequestError('not_ready');
  const finalDrafts = drafts ?? req.drafts;
  const problems = blockingProblems(finalDrafts, new Set(req.evidence.map((e) => e.id)));
  if (problems.length > 0) throw new RequestError(`invalid_stations: ${problems.join(' | ')}`);
  const ids: Types.ObjectId[] = [];
  for (const draft of finalDrafts.filter((d) => d.stations.length > 0)) ids.push(await saveDraftActivity(draft, req.requestedByEmail, req.settings.language));
  req.drafts = finalDrafts;
  req.markModified('drafts');
  req.activityIds = ids;
  req.status = 'saved';
  await req.save();
  return ids;
}

export async function recoverInterruptedRequests(): Promise<number> {
  const result = await GenerationRequest.updateMany(
    { status: { $in: RUNNING_STATUSES } },
    { $set: { status: 'failed', error: 'interrupted', finishedAt: new Date() } },
  );
  return result.modifiedCount;
}
