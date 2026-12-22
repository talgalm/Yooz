import { DEFAULT_LEARNING_SETTINGS, type LearningSettings } from '../../../utils/learning';
import type { CompanyLearning } from '../AdminAiAgentTab/aiAgentApi';

export type MoreLearning = Pick<LearningSettings, 'channel' | 'sendHour' | 'daysToComplete' | 'reminderHoursBefore' | 'retestQuestions' | 'retestFormat' | 'rounds' | 'requireApproval' | 'lessonMaxWords' | 'refresh'>;

export const QUIET_UNTIL_HOUR = 8;
export const QUIET_FROM_HOUR = 21;

export function moreLearningOf(learning: CompanyLearning): MoreLearning {
  const fallback = DEFAULT_LEARNING_SETTINGS;
  return {
    channel: learning.channel ?? fallback.channel,
    sendHour: learning.sendHour ?? fallback.sendHour,
    daysToComplete: learning.daysToComplete ?? fallback.daysToComplete,
    reminderHoursBefore: learning.reminderHoursBefore ?? fallback.reminderHoursBefore,
    retestQuestions: learning.retestQuestions ?? fallback.retestQuestions,
    retestFormat: learning.retestFormat ?? fallback.retestFormat,
    rounds: learning.rounds ?? fallback.rounds,
    requireApproval: learning.requireApproval ?? fallback.requireApproval,
    lessonMaxWords: learning.lessonMaxWords ?? fallback.lessonMaxWords,
    refresh: { ...fallback.refresh, ...learning.refresh },
  };
}

export const sameLearning = (a: CompanyLearning, b: CompanyLearning): boolean =>
  a.enabled === b.enabled && a.passMark === b.passMark && a.daysUntilRetest === b.daysUntilRetest && (a.hoursUntilRetest ?? 0) === (b.hoursUntilRetest ?? 0)
  && JSON.stringify(moreLearningOf(a)) === JSON.stringify(moreLearningOf(b));

export const quietSendHour = (hour: number): boolean => hour < QUIET_UNTIL_HOUR || hour >= QUIET_FROM_HOUR;
