import type { Types } from 'mongoose';
import { Activity, Organization, WeeklyActivity, type IOrganization, type IWeeklyActivity } from '../../models';
import { pretranslateActivity } from '../activityPretranslate';
import { WHOLE_COMPANY } from '../audience';
import { addMissingLesson, matchLesson, type LessonTarget } from '../characterLesson/openingLesson';
import { isLessonStyle, type LessonStyle } from '../characterLesson/types';
import { whileLeased } from '../leases';

type PlanHolder = Pick<IOrganization, 'weeklyPlan' | 'weeklyPlans'>;

export function parsePlanLesson(raw: unknown): { openingLesson: LessonStyle | null | undefined } | null {
  if (raw === undefined || raw === null) return { openingLesson: raw };
  return isLessonStyle(raw) ? { openingLesson: raw } : null;
}

export function ownLesson(organization: PlanHolder, audience: string): LessonStyle | null {
  const plan = audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.find((each) => each.audience === audience);
  return plan?.openingLesson ?? null;
}

export async function savedLesson(organizationId: Types.ObjectId, audience: string): Promise<LessonStyle | null> {
  const organization = await Organization.findById(organizationId, { weeklyPlan: 1, weeklyPlans: 1 }).lean();
  return organization ? ownLesson(organization, audience) : null;
}

const alone = <T>(activityId: Types.ObjectId, work: () => Promise<T>) => whileLeased(`opening-lesson:${activityId}`, work);

async function translateAdded(activityId: Types.ObjectId): Promise<void> {
  const activity = await Activity.findById(activityId, { languages: 1 }).lean();
  await pretranslateActivity(String(activityId), activity?.languages ?? []);
}

const readyWeek = (weeklyId: string) => ({ _id: weeklyId, status: 'planned', 'prepare.status': 'ready', activityId: { $exists: true } });

export async function matchWeekLesson(weeklyId: string): Promise<void> {
  const week = await WeeklyActivity.findOne(readyWeek(weeklyId), { activityId: 1 }).lean();
  const activityId = week?.activityId;
  if (!activityId) return;
  const added = await alone(activityId, async () => {
    const current = await WeeklyActivity.findOne({ ...readyWeek(weeklyId), activityId }, { organizationId: 1, audience: 1, requestId: 1 }).lean();
    if (!current) return false;
    return matchLesson({ activityId, requestId: current.requestId }, await savedLesson(current.organizationId, current.audience ?? WHOLE_COMPANY));
  });
  if (added) await translateAdded(activityId);
}

export async function weeksToMatch(organizationId: Types.ObjectId, audience: string): Promise<string[]> {
  const weeks = await WeeklyActivity.find({ organizationId, audience, status: 'planned', 'prepare.status': 'ready', activityId: { $exists: true } }, { _id: 1 }).sort({ slot: 1 }).lean();
  return weeks.map((week) => String(week._id));
}

export async function openWithLesson(target: LessonTarget, style: LessonStyle | null | undefined): Promise<boolean> {
  if (!style) return false;
  try {
    return await alone(target.activityId, () => addMissingLesson(target, style));
  } catch (err) {
    console.error('[weekly] opening with a lesson failed', String(target.activityId), err);
    return false;
  }
}

export async function completeLesson(week: Pick<IWeeklyActivity, 'activityId' | 'requestId' | 'prepare'>, style: LessonStyle | null | undefined): Promise<void> {
  const { activityId, requestId, prepare } = week;
  if (!prepare || !activityId) return;
  const added = await openWithLesson({ activityId, requestId }, style);
  if (added) translateAdded(activityId).catch((err) => console.error('[weekly] translating the opening lesson failed', String(activityId), err));
}
