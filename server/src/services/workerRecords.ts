import type { Types } from 'mongoose';
import { Activity, Employee, Game, KnowledgeRecord, LearningProcess, Report, SmsNotification, Station, type IEmployee, type ILearningProcess } from '../models';
import { LEARNING_RETEST_TAG } from './learning/types';

export const DELETED_WORKER_NAME = 'עובד שנמחק';

const SECRET_FIELDS = ['accessToken', 'passwordHash', 'resetTokenHash', 'resetExpiresAt', 'resetSentAt', 'tokenVersion'] as const;

export function exportableEmployee<T extends Partial<IEmployee>>(employee: T): Omit<T, (typeof SECRET_FIELDS)[number]> {
  const copy: Record<string, unknown> = { ...employee };
  for (const field of SECRET_FIELDS) delete copy[field];
  return copy as Omit<T, (typeof SECRET_FIELDS)[number]>;
}

type RetestParts = Partial<Pick<ILearningProcess, 'retest' | 'rounds'>>;
type RetestRef = { activityId?: string; gameId?: string; gameIds?: string[]; stationIds?: string[] } | null | undefined;

export function retestLeftovers(processes: RetestParts[]): { activityIds: string[]; gameIds: string[]; stationIds: string[] } {
  const retests: RetestRef[] = processes.flatMap((proc) => [proc.retest, ...(proc.rounds ?? []).map((round) => round.retest)]);
  return {
    activityIds: retests.flatMap((retest) => (retest?.activityId ? [retest.activityId] : [])),
    gameIds: retests.flatMap((retest) => (retest?.gameIds?.length ? retest.gameIds : retest?.gameId ? [retest.gameId] : [])),
    stationIds: retests.flatMap((retest) => retest?.stationIds ?? []),
  };
}

async function workerScope(organizationId: Types.ObjectId, workerId: string) {
  const employee = await Employee.findOne({ _id: workerId, organizationId }).lean();
  if (!employee) return null;
  const reports = await Report.find({ employeeId: employee._id }).lean();
  const processes = await LearningProcess.find({ organizationId, $or: [{ employeeId: employee._id }, { reportId: { $in: reports.map((r) => r._id) } }] }).lean();
  return { employee, reports, processes };
}

export async function workerExport(organizationId: Types.ObjectId, workerId: string) {
  const scope = await workerScope(organizationId, workerId);
  if (!scope) return null;
  const knowledgeRecords = await KnowledgeRecord.find({ organizationId, employeeId: scope.employee._id }).lean();
  return {
    exportedAt: new Date(),
    employee: exportableEmployee(scope.employee),
    reports: scope.reports,
    learningProcesses: scope.processes,
    knowledgeRecords,
  };
}

export async function deleteWorkerRecords(organizationId: Types.ObjectId, workerId: string): Promise<{ reports: number; processes: number; records: number } | null> {
  const scope = await workerScope(organizationId, workerId);
  if (!scope) return null;
  const { employee, reports, processes } = scope;
  const leftovers = retestLeftovers(processes);
  const reportIds = reports.map((report) => report._id);
  await Promise.all([
    leftovers.activityIds.length > 0 && Report.deleteMany({ activityId: { $in: leftovers.activityIds } }),
    leftovers.activityIds.length > 0 && Activity.deleteMany({ _id: { $in: leftovers.activityIds }, learningRetestOf: { $exists: true } }),
    leftovers.gameIds.length > 0 && Game.deleteMany({ _id: { $in: leftovers.gameIds }, tags: LEARNING_RETEST_TAG }),
    leftovers.stationIds.length > 0 && Station.deleteMany({ _id: { $in: leftovers.stationIds }, tags: LEARNING_RETEST_TAG }),
    SmsNotification.deleteMany({ reportId: { $in: reportIds } }),
  ]);
  const records = await KnowledgeRecord.deleteMany({ organizationId, employeeId: employee._id });
  await LearningProcess.deleteMany({ _id: { $in: processes.map((proc) => proc._id) } });
  const anonymized = await Report.updateMany({ employeeId: employee._id }, { $set: { participantName: DELETED_WORKER_NAME }, $unset: { employeeId: 1, email: 1, phoneNumber: 1 } });
  await Employee.deleteOne({ _id: employee._id, organizationId });
  return { reports: anonymized.modifiedCount, processes: processes.length, records: records.deletedCount };
}
