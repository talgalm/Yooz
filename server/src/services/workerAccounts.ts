import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { JWT_SECRET } from '../config';
import { Employee, Organization, type IEmployee } from '../models';
import type { WorkerJwtPayload } from '../types';
import { DEFAULT_LANG, isLanguage, type Lang } from '../utils/languages';
import { normalizePhone } from '../utils/phone';
import { requestAddress, type RateLimitedRequest } from '../utils/participantRateLimit';
import { appBaseUrl, sendEmail } from './email';
import { getSmsProvider } from './sms/smsProvider';
import { placementOfUnit } from './audience';
import { passwordResetMessage } from './learning/messages';
import { claimCodeMessage } from './workerClaimMessage';

export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
const BCRYPT_ROUNDS = 10;
const WORKER_TOKEN_DAYS = 30;
const INVITE_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^0\d{8,9}$/;
const CLAIM_CODE_PATTERN = /^\d{6}$/;
const MAX_NAME = 80;
export const RESET_VALID_MS = 60 * 60_000;
export const RESET_GAP_MS = 5 * 60_000;
export const CLAIM_VALID_MINUTES = 10;
export const CLAIM_GAP_MS = 60_000;
export const CLAIM_MAX_ATTEMPTS = 5;
const CLAIM_FIELDS = { claimCodeHash: 1, claimExpiresAt: 1, claimAttempts: 1, claimSentAt: 1 } as const;

export type WorkerLanguage = Lang;

export class WorkerAccountError extends Error {
  constructor(public readonly code: 'invalid_invite' | 'invalid_email' | 'invalid_phone' | 'email_taken' | 'phone_taken' | 'weak_password' | 'bad_credentials' | 'invalid_reset' | 'invalid_code' | 'code_expired' | 'send_failed') {
    super(code);
  }
}

export function loginEmail(value: unknown): string | null {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 200 && EMAIL_PATTERN.test(email) ? email : null;
}

export function loginPhone(value: unknown): string | null {
  if (typeof value !== 'string' || value.includes('@')) return null;
  const phone = normalizePhone(value);
  return PHONE_PATTERN.test(phone) ? phone : null;
}

export function loginUsername(value: unknown): string | null {
  return loginEmail(value) ?? loginPhone(value);
}

export function acceptablePassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= MIN_PASSWORD && value.length <= MAX_PASSWORD;
}

export function newInviteToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function newClaimCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashClaimCode(employeeId: Types.ObjectId | string, code: string): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(`claim:${String(employeeId)}:${code}`).digest('hex');
}

export function sameClaimCode(storedHash: string, employeeId: Types.ObjectId | string, code: string): boolean {
  const stored = Buffer.from(storedHash, 'hex');
  const candidate = Buffer.from(hashClaimCode(employeeId, code), 'hex');
  return stored.length === candidate.length && stored.length > 0 && crypto.timingSafeEqual(stored, candidate);
}

export function displayNameFor(email: string): string {
  return email.split('@')[0] || email;
}

export function workerLanguage(value: unknown): WorkerLanguage {
  return typeof value === 'string' && isLanguage(value) ? value : DEFAULT_LANG;
}

export function accessAttemptKey(req: RateLimitedRequest): string | null {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { login?: unknown; email?: unknown };
  const raw = body.login ?? body.email;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const login = loginUsername(raw) ?? raw.trim().toLowerCase().slice(0, 200);
  return `${requestAddress(req)}|${login}`;
}

export function workerIdFromRequest(req: Pick<RateLimitedRequest, 'headers'>): string | null {
  const header = req.headers?.['authorization'];
  const raw = Array.isArray(header) ? header[0] : header;
  return readWorkerToken(typeof raw === 'string' ? raw.split(' ')[1] : undefined)?.employeeId ?? null;
}

export function issueWorkerToken(employee: Pick<IEmployee, '_id' | 'organizationId' | 'tokenVersion'>): string {
  const payload: WorkerJwtPayload = { realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId), v: employee.tokenVersion ?? 0 };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: `${WORKER_TOKEN_DAYS}d` });
}

export function readWorkerToken(token: unknown): WorkerJwtPayload | null {
  if (typeof token !== 'string' || !token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as Partial<WorkerJwtPayload>;
    if (decoded.realm !== 'worker' || !decoded.employeeId || !decoded.organizationId) return null;
    if (!Types.ObjectId.isValid(decoded.employeeId) || !Types.ObjectId.isValid(decoded.organizationId)) return null;
    const v = typeof decoded.v === 'number' && Number.isInteger(decoded.v) ? decoded.v : 0;
    return { realm: 'worker', employeeId: decoded.employeeId, organizationId: decoded.organizationId, v };
  } catch {
    return null;
  }
}

export function tokenStillValid(employee: Pick<IEmployee, 'disabledAt' | 'tokenVersion'>, worker: Pick<WorkerJwtPayload, 'v'>): boolean {
  if (employee.disabledAt) return false;
  return (employee.tokenVersion ?? 0) === (worker.v ?? 0);
}

async function activeEmployeeFor(worker: WorkerJwtPayload) {
  const employee = await Employee.findOne(
    { _id: worker.employeeId, organizationId: worker.organizationId },
    { name: 1, email: 1, phone: 1, username: 1, disabledAt: 1, tokenVersion: 1 },
  ).lean();
  return employee && tokenStillValid(employee, worker) ? employee : null;
}

export async function checkWorkerToken(token: unknown): Promise<WorkerJwtPayload | null> {
  const worker = readWorkerToken(token);
  if (!worker) return null;
  return (await activeEmployeeFor(worker)) ? worker : null;
}

export async function organizationForInvite(token: unknown) {
  if (typeof token !== 'string' || !INVITE_PATTERN.test(token)) throw new WorkerAccountError('invalid_invite');
  const organization = await Organization.findOne({ inviteToken: token }, { name: 1, logoUrl: 1, workerLogin: 1, sites: 1 }).lean();
  if (!organization) throw new WorkerAccountError('invalid_invite');
  return organization;
}

function isDuplicateKey(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

interface RegistrationInput {
  inviteToken: unknown;
  login: unknown;
  password: unknown;
  language: unknown;
  name?: unknown;
  place?: unknown;
}

async function readRegistration(input: RegistrationInput) {
  const organization = await organizationForInvite(input.inviteToken);
  const byPhone = organization.workerLogin === 'phone';
  const username = byPhone ? loginPhone(input.login) : loginEmail(input.login);
  if (!username) throw new WorkerAccountError(byPhone ? 'invalid_phone' : 'invalid_email');
  if (!acceptablePassword(input.password)) throw new WorkerAccountError('weak_password');
  const taken = new WorkerAccountError(byPhone ? 'phone_taken' : 'email_taken');
  if (await Employee.exists({ username })) throw taken;
  return {
    organization,
    byPhone,
    username,
    password: input.password,
    taken,
    language: workerLanguage(input.language),
    contact: byPhone ? { phone: username } : { email: username },
    placement: placementOfUnit(organization, input.place),
  };
}

type Registration = Awaited<ReturnType<typeof readRegistration>>;

async function placeWorker(employeeId: Types.ObjectId, placement: Registration['placement']): Promise<void> {
  if (placement) await Employee.updateOne({ _id: employeeId, siteId: { $exists: false } }, { $set: placement });
}

async function sendClaimCode(employeeId: Types.ObjectId, registration: Registration, now: Date): Promise<void> {
  const code = newClaimCode();
  const pending = await Employee.findOneAndUpdate(
    { _id: employeeId, username: { $exists: false }, $or: [{ claimSentAt: null }, { claimSentAt: { $lt: new Date(now.getTime() - CLAIM_GAP_MS) } }] },
    { $set: { claimCodeHash: hashClaimCode(employeeId, code), claimExpiresAt: new Date(now.getTime() + CLAIM_VALID_MINUTES * 60_000), claimAttempts: 0, claimSentAt: now } },
    { returnDocument: 'after', projection: { _id: 1 } },
  );
  if (!pending) return;
  const message = claimCodeMessage({ language: registration.language, code, organization: registration.organization.name, validMinutes: CLAIM_VALID_MINUTES });
  const result = registration.byPhone
    ? await getSmsProvider().send(registration.username, message.sms)
    : await sendEmail({ to: [registration.username], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' });
  if (result.success) return;
  console.error('[worker] claim code failed', String(employeeId), result.error);
  await Employee.updateOne({ _id: employeeId, claimSentAt: now }, { $unset: CLAIM_FIELDS });
  throw new WorkerAccountError('send_failed');
}

export type RegistrationResult = { token: string } | { verify: 'sent' };

export async function registerWorker(input: RegistrationInput, now = new Date()): Promise<RegistrationResult> {
  const registration = await readRegistration(input);
  const imported = await Employee.findOne(
    { organizationId: registration.organization._id, ...registration.contact, username: { $exists: false } },
    { _id: 1, disabledAt: 1 },
  ).lean();
  if (imported?.disabledAt) throw registration.taken;
  if (imported) {
    await sendClaimCode(imported._id, registration, now);
    return { verify: 'sent' };
  }
  const typedName = typeof input.name === 'string' ? input.name.trim().slice(0, MAX_NAME) : '';
  const passwordHash = await bcrypt.hash(registration.password, BCRYPT_ROUNDS);
  try {
    const employee = await Employee.create({
      organizationId: registration.organization._id,
      name: typedName || (registration.byPhone ? registration.username : displayNameFor(registration.username)),
      ...registration.contact,
      accessToken: crypto.randomBytes(24).toString('base64url'),
      username: registration.username,
      passwordHash,
      language: registration.language,
      registeredAt: now,
      lastLoginAt: now,
    });
    await placeWorker(employee._id, registration.placement);
    return { token: issueWorkerToken(employee) };
  } catch (err) {
    if (isDuplicateKey(err)) throw registration.taken;
    throw err;
  }
}

export async function verifyWorkerClaim(input: RegistrationInput & { code: unknown }, now = new Date()): Promise<{ token: string }> {
  const registration = await readRegistration(input);
  const code = typeof input.code === 'string' ? input.code.trim() : '';
  if (!CLAIM_CODE_PATTERN.test(code)) throw new WorkerAccountError('invalid_code');
  const attempt = await Employee.findOneAndUpdate(
    {
      organizationId: registration.organization._id,
      ...registration.contact,
      username: { $exists: false },
      claimCodeHash: { $type: 'string' },
      claimExpiresAt: { $gt: now },
      claimAttempts: { $lt: CLAIM_MAX_ATTEMPTS },
    },
    { $inc: { claimAttempts: 1 } },
    { returnDocument: 'after', projection: { _id: 1, claimCodeHash: 1, disabledAt: 1 } },
  );
  if (!attempt?.claimCodeHash) throw new WorkerAccountError('code_expired');
  if (attempt.disabledAt) throw registration.taken;
  if (!sameClaimCode(attempt.claimCodeHash, attempt._id, code)) throw new WorkerAccountError('invalid_code');
  const passwordHash = await bcrypt.hash(registration.password, BCRYPT_ROUNDS);
  try {
    const claimed = await Employee.findOneAndUpdate(
      { _id: attempt._id, username: { $exists: false }, claimCodeHash: attempt.claimCodeHash, disabledAt: null },
      {
        $set: { username: registration.username, passwordHash, registeredAt: now, lastLoginAt: now },
        $unset: CLAIM_FIELDS,
      },
      { returnDocument: 'after' },
    );
    if (!claimed) throw new WorkerAccountError('code_expired');
    await placeWorker(claimed._id, registration.placement);
    return { token: issueWorkerToken(claimed) };
  } catch (err) {
    if (isDuplicateKey(err)) throw registration.taken;
    throw err;
  }
}

let missingAccountHash: Promise<string> | null = null;

function hashForMissingAccount(): Promise<string> {
  missingAccountHash ??= bcrypt.hash(crypto.randomBytes(16).toString('hex'), BCRYPT_ROUNDS);
  return missingAccountHash;
}

export async function loginWorker(input: { login: unknown; password: unknown }, now = new Date()) {
  const username = loginUsername(input.login);
  const password = typeof input.password === 'string' ? input.password : '';
  const employee = username ? await Employee.findOne({ username }) : null;
  const matches = await bcrypt.compare(password, employee?.passwordHash ?? await hashForMissingAccount());
  if (!employee?.passwordHash || !matches || employee.disabledAt) throw new WorkerAccountError('bad_credentials');
  await Employee.updateOne({ _id: employee._id }, { $set: { lastLoginAt: now } });
  return { token: issueWorkerToken(employee), language: employee.language };
}

async function sendReset(employeeId: Types.ObjectId | string, now: Date): Promise<boolean> {
  const token = crypto.randomBytes(24).toString('base64url');
  const employee = await Employee.findOneAndUpdate(
    { _id: employeeId, username: { $type: 'string' }, disabledAt: null, $or: [{ resetSentAt: null }, { resetSentAt: { $lt: new Date(now.getTime() - RESET_GAP_MS) } }] },
    { $set: { resetTokenHash: hashResetToken(token), resetExpiresAt: new Date(now.getTime() + RESET_VALID_MS), resetSentAt: now } },
    { returnDocument: 'after' },
  );
  if (!employee?.username) return false;
  const message = passwordResetMessage({ language: employee.language, link: `${appBaseUrl()}/my/reset/${token}` });
  const result = employee.username.includes('@')
    ? await sendEmail({ to: [employee.username], subject: message.subject, text: message.text, html: message.html, fromName: 'YOOZ' })
    : await getSmsProvider().send(employee.phone ?? employee.username, message.sms);
  if (result.success) return true;
  console.error('[worker] reset email failed', String(employee._id), result.error);
  await Employee.updateOne({ _id: employee._id, resetSentAt: now }, { $unset: { resetSentAt: 1, resetTokenHash: 1, resetExpiresAt: 1 } });
  return false;
}

export async function requestPasswordReset(rawLogin: unknown, now = new Date()): Promise<void> {
  const username = loginUsername(rawLogin);
  if (!username) throw new WorkerAccountError('invalid_email');
  const employee = await Employee.findOne({ username, disabledAt: null }, { _id: 1 }).lean();
  if (employee) await sendReset(employee._id, now);
}

export async function resetPassword(input: { token: unknown; password: unknown }, now = new Date()) {
  const token = typeof input.token === 'string' ? input.token : '';
  if (!token || token.length < 20) throw new WorkerAccountError('invalid_reset');
  if (!acceptablePassword(input.password)) throw new WorkerAccountError('weak_password');
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const employee = await Employee.findOneAndUpdate(
    { resetTokenHash: hashResetToken(token), resetExpiresAt: { $gt: now }, disabledAt: null },
    { $set: { passwordHash, lastLoginAt: now }, $unset: { resetTokenHash: 1, resetExpiresAt: 1 }, $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' },
  );
  if (!employee) throw new WorkerAccountError('invalid_reset');
  return { token: issueWorkerToken(employee), language: employee.language };
}

export interface ActivityWorker {
  _id: Types.ObjectId;
  name: string;
  email?: string;
  phone?: string;
}

export async function workerForActivity(token: unknown, activityOrganizationId: unknown): Promise<ActivityWorker | null> {
  const worker = readWorkerToken(token);
  if (!worker || !activityOrganizationId || String(activityOrganizationId) !== worker.organizationId) return null;
  const employee = await activeEmployeeFor(worker);
  if (!employee) return null;
  return { _id: employee._id, name: employee.name, email: employee.email ?? loginEmail(employee.username) ?? undefined, phone: employee.phone };
}

export function requiresWorkerLogin(activity: { organizationId?: unknown; connectionType?: string }): boolean {
  return Boolean(activity.organizationId) && (activity.connectionType || 'single') === 'single';
}

export function recordsOnWorker(activity: { organizationId?: unknown; connectionType?: string }, staffPreview: boolean): boolean {
  return requiresWorkerLogin(activity) && !staffPreview;
}
