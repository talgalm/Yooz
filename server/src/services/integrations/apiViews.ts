import type { ILearningProcess } from '../../models';
import { weakTopicsOf } from '../learning/report';

export interface ApiProcess {
  id: string;
  kind: string;
  status: string;
  round: number;
  test: { id: string; name: string };
  worker: { id: string | null; name: string; email?: string; phone?: string };
  firstScore: number | null;
  retestScore: number | null;
  passMark: number;
  weakTopics: string[];
  externalId?: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
}

type ApiProcessSource = Pick<ILearningProcess, '_id' | 'kind' | 'status' | 'round' | 'activityId' | 'employeeId' | 'firstScore' | 'retest' | 'settings' | 'topics' | 'externalId' | 'createdAt' | 'updatedAt' | 'closedAt'>;

export function apiProcess(proc: ApiProcessSource, testName: string, worker: { name: string; email?: string; phone?: string } | null): ApiProcess {
  return {
    id: String(proc._id),
    kind: proc.kind ?? 'remedial',
    status: proc.status,
    round: proc.round ?? 1,
    test: { id: String(proc.activityId), name: testName },
    worker: {
      id: proc.employeeId ? String(proc.employeeId) : null,
      name: worker?.name ?? '',
      ...(worker?.email && { email: worker.email }),
      ...(worker?.phone && { phone: worker.phone }),
    },
    firstScore: typeof proc.firstScore === 'number' ? proc.firstScore : null,
    retestScore: typeof proc.retest?.score === 'number' ? proc.retest.score : null,
    passMark: proc.settings?.passMark ?? 0,
    weakTopics: weakTopicsOf(proc),
    ...(proc.externalId && { externalId: proc.externalId }),
    createdAt: proc.createdAt,
    updatedAt: proc.updatedAt,
    closedAt: proc.closedAt ?? null,
  };
}
