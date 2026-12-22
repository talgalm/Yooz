import type { Types } from 'mongoose';
import { Employee, LearningProcess, Report, type IOrganization } from '../models';
import { OPEN_STATUSES } from './learning/types';
import type { WorkerLanguage } from './workerAccounts';

export const WORKER_LANGUAGES: readonly WorkerLanguage[] = ['he', 'en'];

const LANGUAGE_NAMES: Record<WorkerLanguage, string[]> = {
  he: ['he', 'heb', 'hebrew', 'עברית', 'עב'],
  en: ['en', 'eng', 'english', 'אנגלית', 'אנג'],
};

export function isWorkerLanguage(value: unknown): value is WorkerLanguage {
  return WORKER_LANGUAGES.some((language) => language === value);
}

export function languageFromCell(value: unknown): WorkerLanguage | null {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return null;
  return WORKER_LANGUAGES.find((language) => LANGUAGE_NAMES[language].includes(text)) ?? null;
}

export function companyWorkerLanguage(organization: Pick<IOrganization, 'workerLanguage'> | null | undefined): WorkerLanguage {
  return isWorkerLanguage(organization?.workerLanguage) ? organization.workerLanguage : 'he';
}

export async function setWorkerLanguage(employeeId: Types.ObjectId, language: WorkerLanguage): Promise<void> {
  await Promise.all([
    Employee.updateOne({ _id: employeeId }, { $set: { language } }),
    LearningProcess.updateMany({ employeeId, status: { $in: OPEN_STATUSES } }, { $set: { language } }),
    Report.updateMany({ employeeId, completionStatus: { $ne: 'completed' } }, { $set: { lang: language } }),
  ]);
}
