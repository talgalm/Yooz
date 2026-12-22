import { Types } from 'mongoose';
import { Activity, Employee, LearningProcess } from '../../models';
import { queueAnalysis, resolveEmployee } from './processRunner';
import { sanitizeLearningSettings } from './settings';
import { OPEN_STATUSES, type ExternalAnswer, type LearningLanguage } from './types';
import { DEFAULT_LANG, isLanguage } from '../../utils/languages';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ANSWERS = 200;

export interface ExternalResultInput {
  testId: string;
  resultId: string;
  worker: { name: string; email?: string; phone?: string; language: LearningLanguage };
  answers: ExternalAnswer[];
  completedAt: Date;
}

export class ExternalResultError extends Error {
  constructor(readonly code: 'test_not_found' | 'learning_off' | 'process_open' | 'worker_disabled', readonly processId?: string) {
    super(code);
  }
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function parseExternalResult(body: unknown, now = new Date()): { value?: ExternalResultInput; error?: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const testId = text(input.testId, 40);
  if (!Types.ObjectId.isValid(testId)) return { error: 'testId must be the id of a YOOZ test activity' };
  const resultId = text(input.resultId, 100);
  if (!resultId) return { error: 'resultId is required (your own id for this result, used to ignore repeats)' };
  const worker = (input.worker && typeof input.worker === 'object' ? input.worker : {}) as Record<string, unknown>;
  const email = text(worker.email, 200).toLowerCase();
  const phone = text(worker.phone, 30).replace(/[^\d+]/g, '');
  if (email && !EMAIL.test(email)) return { error: 'worker.email is not a valid email' };
  if (!email && !/^\+?\d{9,15}$/.test(phone)) return { error: 'worker.email or worker.phone is required' };
  const name = text(worker.name, 100) || (email ? email.split('@')[0] : phone);
  const language: LearningLanguage = typeof worker.language === 'string' && isLanguage(worker.language) ? worker.language : DEFAULT_LANG;
  if (!Array.isArray(input.answers) || input.answers.length === 0) return { error: 'answers must be a non-empty array' };
  if (input.answers.length > MAX_ANSWERS) return { error: `answers can have up to ${MAX_ANSWERS} items` };
  const answers: ExternalAnswer[] = [];
  for (const [i, raw] of input.answers.entries()) {
    const answer = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const question = text(answer.question, 300);
    if (!question) return { error: `answers[${i}].question is required` };
    if (typeof answer.correct !== 'boolean') return { error: `answers[${i}].correct must be true or false` };
    const topic = text(answer.topic, 80);
    const correctAnswer = text(answer.correctAnswer, 200);
    answers.push({ text: question, isCorrect: answer.correct, ...(topic && { topic }), ...(correctAnswer && { correctAnswer }) });
  }
  let completedAt = now;
  if (input.completedAt !== undefined) {
    const parsed = new Date(String(input.completedAt));
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() > now.getTime() + 60_000) return { error: 'completedAt must be an ISO date that is not in the future' };
    completedAt = parsed;
  }
  return {
    value: {
      testId,
      resultId,
      worker: { name, ...(email && { email }), ...(phone && { phone }), language },
      answers,
      completedAt,
    },
  };
}

export async function submitExternalResult(organizationId: string, input: ExternalResultInput, now = new Date()): Promise<{ processId: string; duplicate: boolean }> {
  const orgId = new Types.ObjectId(organizationId);
  const existing = await LearningProcess.findOne({ organizationId: orgId, externalId: input.resultId }, { _id: 1 }).lean();
  if (existing) return { processId: String(existing._id), duplicate: true };
  const test = await Activity.findOne({ _id: input.testId, organizationId: orgId, learningRetestOf: { $exists: false } }, { learning: 1, name: 1 }).lean();
  if (!test) throw new ExternalResultError('test_not_found');
  const settings = sanitizeLearningSettings(test.learning);
  if (!settings.enabled) throw new ExternalResultError('learning_off');
  const known = await Employee.findOne(input.worker.email ? { organizationId: orgId, email: input.worker.email } : { organizationId: orgId, phone: input.worker.phone });
  if (known?.disabledAt) throw new ExternalResultError('worker_disabled');
  if (known) {
    const open = await LearningProcess.findOne({ activityId: test._id, employeeId: known._id, status: { $in: OPEN_STATUSES } }, { _id: 1 }).lean();
    if (open) throw new ExternalResultError('process_open', String(open._id));
  }
  const employee = known ?? await resolveEmployee(orgId, { participantName: input.worker.name, email: input.worker.email, phoneNumber: input.worker.phone }, input.worker.language);
  try {
    const proc = await LearningProcess.create({
      organizationId: orgId,
      activityId: test._id,
      employeeId: employee._id,
      externalId: input.resultId,
      external: { answers: input.answers, completedAt: input.completedAt },
      status: 'pending',
      analyzeAfter: now,
      language: known ? known.language : input.worker.language,
      settings,
      log: [{ at: now, step: 'external', message: `תוצאה התקבלה ממערכת חיצונית: ${input.answers.length} תשובות` }],
    });
    queueAnalysis(String(proc._id));
    return { processId: String(proc._id), duplicate: false };
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    const again = await LearningProcess.findOne({ organizationId: orgId, externalId: input.resultId }, { _id: 1 }).lean();
    if (!again) throw err;
    return { processId: String(again._id), duplicate: true };
  }
}
