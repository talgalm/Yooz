import type { Types } from 'mongoose';
import { LearningProcess, type IActivity } from '../../models';
import { retestStationsOf } from './retestStations';
import { learningBlockers, sanitizeLearningSettings } from './settings';
import { SCORE_GRADED_KINDS, type LearningStatus, type ProcessKind, type RetestKind } from './types';

export type AfterFail = 'lesson' | 'new_lesson' | 'none';

export interface FailFollowUp {
  passMark: number;
  next: AfterFail;
}

export function retestFollowUp(proc: { status: LearningStatus; kind?: ProcessKind; round?: number; settings: unknown; stationKinds: RetestKind[] }): FailFollowUp | null {
  if (proc.status !== 'retest_sent') return null;
  if (proc.stationKinds.some((kind) => SCORE_GRADED_KINDS.includes(kind))) return null;
  const settings = sanitizeLearningSettings({ ...(proc.settings as Record<string, unknown>), enabled: true });
  const round = proc.round ?? 1;
  const refreshQuiz = proc.kind === 'refresh' && round === 0;
  return { passMark: settings.passMark, next: refreshQuiz ? 'lesson' : round < settings.rounds ? 'new_lesson' : 'none' };
}

export function testFollowUp(activity: Pick<IActivity, 'learning' | 'status' | 'connectionType' | 'loginFields' | 'organizationId'>): FailFollowUp | null {
  if (activity.status === 'preview' || !activity.learning) return null;
  const settings = sanitizeLearningSettings(activity.learning);
  if (!settings.enabled || learningBlockers(activity).length > 0) return null;
  return { passMark: settings.passMark, next: 'lesson' };
}

export async function failFollowUp(activity: Pick<IActivity, 'learning' | 'learningRetestOf' | 'status' | 'connectionType' | 'loginFields' | 'organizationId'>): Promise<FailFollowUp | null> {
  if (!activity.learningRetestOf) return testFollowUp(activity);
  const proc = await LearningProcess.findById(activity.learningRetestOf as Types.ObjectId, { status: 1, kind: 1, round: 1, settings: 1, retest: 1 }).lean();
  if (!proc) return null;
  return retestFollowUp({ status: proc.status, kind: proc.kind, round: proc.round, settings: proc.settings, stationKinds: retestStationsOf(proc.retest).map((station) => station.kind) });
}
