import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { JWT_SECRET } from '../config';
import { Employee, Organization, type IEmployee } from '../models';
import type { WorkerJwtPayload } from '../types';
import { normalizePhone } from '../utils/phone';
import { appBaseUrl, sendEmail } from './email';
import { getSmsProvider } from './sms/smsProvider';
import { placementOfUnit } from './audience';
import { passwordResetMessage } from './learning/messages';

export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
const BCRYPT_ROUNDS = 10;
const WORKER_TOKEN_DAYS = 30;
const INVITE_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^0\d{8,9}$/;
const MAX_NAME = 80;
export const RESET_VALID_MS = 60 * 60_000;
export const RESET_GAP_MS = 5 * 60_000;

export type WorkerLanguage = 'he' | 'en';

export class WorkerAccountError extends Error {
  constructor(public readonly code: 'invalid_invite' | 'invalid_email' | 'invalid_phone' | 'email_taken' | 'phone_taken' | 'weak_password' | 'bad_credentials' | 'invalid_reset') {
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

export function displayNameFor(email: string): string {
  return email.split('@')[0] || email;
}

export function workerLanguage(value: unknown): WorkerLanguage {
  return value === 'en' ? 'en' : 'he';
}

export function issueWorkerToken(employee: Pick<IEmployee, '_id' | 'organizationId'>): string {
  const payload: WorkerJwtPayload = { realm: 'worker', employeeId: String(employee._id), organizationId: String(employee.organizationId) };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: `${WORKER_TOKEN_DAYS}d` });
}

export function readWorkerToken(token: unknown): WorkerJwtPayload | null {
  if (typeof token !== 'string' || !token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as Partial<WorkerJwtPayload>;
    if (decoded.realm !== 'worker' || !decoded.employeeId || !decoded.organizationId) return null;
    if (!Types.ObjectId.isValid(decoded.employeeId) || !Types.ObjectId.isValid(decoded.organizationId)) return null;
    return { realm: 'worker', employeeId: decoded.employeeId, organizationId: decoded.organizationId };
  } catch {
    return null;
  }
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

export async function registerWorker(input: { inviteToken: unknown; login: unknown; password: unknown; language: unknown; name?: unknown; place?: unknown }, now = new Date()) {
  const organization = await organizationForInvite(input.inviteToken);
  const placement = placementOfUnit(organization, input.place);
  const byPhone = organization.workerLogin === 'phone';
  const username = byPhone ? loginPhone(input.login) : loginEmail(input.login);
  if (!username) throw new WorkerAccountError(byPhone ? 'invalid_phone' : 'invalid_email');
  if (!acceptablePassword(input.password)) throw new WorkerAccountError('weak_password');
  const taken = new WorkerAccountError(byPhone ? 'phone_taken' : 'email_taken');
  if (await Employee.exists({ username })) throw taken;
  const contact = byPhone ? { phone: username } : { email: username };
  const typedName = typeof input.name === 'string' ? input.name.trim().slice(0, MAX_NAME) : '';
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const account = { username, passwordHash, language: workerLanguage(input.language), registeredAt: now, lastLoginAt: now };
  try {
    const claimed = await Employee.findOneAndUpdate(
      { organizationId: organization._id, ...contact, username: { $exists: false } },
      { $set: account },
      { returnDocument: 'after' },
    );
    const employee = claimed ?? await Employee.create({
      organizationId: organization._id,
      name: typedName || (byPhone ? username : displayNameFor(username)),
      ...contact,
      accessToken: crypto.randomBytes(24).toString('base64url'),
      ...account,
    });
    if (placement) await Employee.updateOne({ _id: employee._id, siteId: { $exists: false } }, { $set: placement });
    return { token: issueWorkerToken(employee) };
  } catch (err) {
    if (isDuplicateKey(err)) throw taken;
    throw err;
  }
}

export async function loginWorker(input: { login: unknown; password: unknown }, now = new Date()) {
  const username = loginUsername(input.login);
  const password = typeof input.password === 'string' ? input.password : '';
  const employee = username ? await Employee.findOne({ username }) : null;
  const matches = employee?.passwordHash ? await bcrypt.compare(password, employee.passwordHash) : false;
  if (!employee || !matches) throw new WorkerAccountError('bad_credentials');
  await Employee.updateOne({ _id: employee._id }, { $set: { lastLoginAt: now } });
  return { token: issueWorkerToken(employee), language: employee.language };
}

async function sendReset(employeeId: Types.ObjectId | string, now: Date): Promise<boolean> {
  const token = crypto.randomBytes(24).toString('base64url');
  const employee = await Employee.findOneAndUpdate(
    { _id: employeeId, username: { $type: 'string' }, $or: [{ resetSentAt: null }, { resetSentAt: { $lt: new Date(now.getTime() - RESET_GAP_MS) } }] },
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
  const employee = await Employee.findOne({ username }, { _id: 1 }).lean();
  if (employee) await sendReset(employee._id, now);
}

export async function resetPassword(input: { token: unknown; password: unknown }, now = new Date()) {
  const token = typeof input.token === 'string' ? input.token : '';
  if (!token || token.length < 20) throw new WorkerAccountError('invalid_reset');
  if (!acceptablePassword(input.password)) throw new WorkerAccountError('weak_password');
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const employee = await Employee.findOneAndUpdate(
    { resetTokenHash: hashResetToken(token), resetExpiresAt: { $gt: now } },
    { $set: { passwordHash, lastLoginAt: now }, $unset: { resetTokenHash: 1, resetExpiresAt: 1 } },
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
  const employee = await Employee.findOne({ _id: worker.employeeId, organizationId: worker.organizationId }, { name: 1, email: 1, phone: 1, username: 1 }).lean();
  if (!employee) return null;
  return { _id: employee._id, name: employee.name, email: employee.email ?? loginEmail(employee.username) ?? undefined, phone: employee.phone };
}

export function requiresWorkerLogin(activity: { organizationId?: unknown; connectionType?: string }): boolean {
  return Boolean(activity.organizationId) && (activity.connectionType || 'single') === 'single';
}
