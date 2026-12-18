import { Types } from 'mongoose';
import { Employee, KnowledgeDocument, WeeklyActivity, type IOrganization, type ISite } from '../models';
import { departmentAudience, siteAudience } from './audience';
import { averageLevel } from './learning/knowledge';
import { companyKnowledge } from './learning/knowledgeStore';
import { averageReadiness, type Readiness } from './learning/readiness';
import { nextPublication, upcomingSlots } from './weekly/slots';
import { moveCompanyPlanToSite, planOf, scheduledAudiences, scheduleState, type ScheduleState } from './weekly/weeklyRunner';

export const LISTED_WORKER = { $or: [{ username: { $type: 'string' as const } }, { importedAt: { $exists: true } }, { siteId: { $exists: true } }] };
const SIGNED_UP_OR_IMPORTED = { $or: [{ username: { $type: 'string' as const } }, { importedAt: { $exists: true } }] };

export interface GroupSummary {
  _id: string;
  workers: number;
  units: Record<string, { workers: number; documents: number; topics: number; nextAt: Date | null; schedule: ScheduleState }>;
  documents: number;
  readiness: number | null;
  knowledge: number | null;
  nextAt: Date | null;
}

type Placed = { siteId?: unknown; departmentId?: unknown };
type WeekRow = { audience?: string; slot: Date; status: string; publishAt?: Date | null };

export interface GroupInput {
  sites: Pick<ISite, '_id' | 'departments'>[];
  workers: Placed[];
  documents: { topics?: string[]; departmentTopics?: { departmentId: unknown; topic?: string }[]; status: string }[];
  weeks: WeekRow[];
  readiness: (Placed & { readiness: Readiness; summary: { level: number | null } })[];
  slots: Record<string, Date[]>;
  states?: Record<string, ScheduleState>;
  now: Date;
}

export function summarizeGroups({ sites, workers, documents, weeks, readiness, slots, states = {}, now }: GroupInput): { groups: GroupSummary[]; unplaced: number } {
  const groups = sites.map((site) => {
    const id = String(site._id);
    const general = siteAudience(site._id);
    const units = [{ id, audience: general }, ...site.departments.map((d) => ({ id: String(d._id), audience: departmentAudience(d._id) }))];
    const own = workers.filter((w) => String(w.siteId) === id);
    const workersOf = (unit: (typeof units)[number]) => (unit.id === id ? own.length : own.filter((w) => String(w.departmentId) === unit.id).length);
    const reachesUnit = (d: GroupInput['documents'][number], unitId: string) => (d.departmentTopics ?? []).some((entry) => String(entry.departmentId) === unitId);
    const ownDocuments = documents.filter((d) => site.departments.some((department) => reachesUnit(d, String(department._id))));
    const reaching = (unit: (typeof units)[number]) => (unit.id === id ? ownDocuments : ownDocuments.filter((d) => reachesUnit(d, unit.id)));
    const material = (unit: (typeof units)[number]) => (unit.id === id && site.departments.length === 0 ? documents : reaching(unit));
    const topicsOf = (unitIds: string[]) => ownDocuments
      .filter((d) => d.status === 'ready')
      .reduce((sum, d) => sum + new Set((d.departmentTopics ?? []).filter((entry) => unitIds.includes(String(entry.departmentId)) && (d.topics ?? []).includes(entry.topic ?? '')).map((entry) => entry.topic)).size, 0);
    const scheduled = units.filter((unit) => workersOf(unit) > 0 && (slots[unit.audience]?.length ?? 0) > 0 && (material(unit).some((d) => d.status === 'ready') || weeks.some((w) => w.audience === unit.audience && w.status === 'planned'))).map((unit) => unit.audience);
    const nextOf = (audience: string) => (scheduled.includes(audience) ? nextPublication(slots[audience], weeks.filter((w) => w.audience === audience), now) : null);
    const next = scheduled
      .map(nextOf)
      .filter((at): at is Date => at !== null)
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
    const scheduleOf = (unit: (typeof units)[number]): ScheduleState => states[unit.audience] ?? ((slots[unit.audience]?.length ?? 0) > 0 ? 'active' : 'none');
    return {
      _id: id,
      workers: own.length,
      units: Object.fromEntries(units.map((unit) => [unit.id, { workers: workersOf(unit), documents: reaching(unit).length, topics: topicsOf(unit.id === id ? site.departments.map((d) => String(d._id)) : [unit.id]), nextAt: nextOf(unit.audience), schedule: scheduleOf(unit) }])),
      documents: ownDocuments.length,
      readiness: averageReadiness(readiness.filter((w) => String(w.siteId) === id).map((w) => w.readiness)),
      knowledge: averageLevel(readiness.filter((w) => String(w.siteId) === id).map((w) => w.summary.level)),
      nextAt: next,
    };
  });
  return { groups, unplaced: workers.filter((w) => !w.siteId).length };
}

export async function groupSummaries(organization: Pick<IOrganization, '_id' | 'sites' | 'weeklyPlan' | 'weeklyPlans'>, now = new Date()) {
  const sites = organization.sites ?? [];
  const slots = Object.fromEntries(scheduledAudiences(organization).map((audience) => [audience, upcomingSlots(planOf(organization, audience), now)]));
  const states = Object.fromEntries(sites.flatMap((site) => [siteAudience(site._id), ...site.departments.map((d) => departmentAudience(d._id))]).map((audience) => [audience, scheduleState(organization, audience, now)]));
  const scheduling = Object.keys(slots).length > 0;
  const [workers, documents, weeks, knowledge] = await Promise.all([
    Employee.find({ organizationId: organization._id, disabledAt: null, ...LISTED_WORKER }, { siteId: 1, departmentId: 1 }).lean(),
    KnowledgeDocument.find({ bankKey: String(organization._id) }, { topics: 1, departmentTopics: 1, status: 1 }).lean(),
    scheduling ? WeeklyActivity.find({ organizationId: organization._id, $or: [{ slot: { $gte: now } }, { publishAt: { $gt: now } }] }, { audience: 1, slot: 1, status: 1, publishAt: 1 }).lean() : Promise.resolve([]),
    sites.length > 0 ? companyKnowledge(String(organization._id), now) : Promise.resolve(null),
  ]);
  return summarizeGroups({
    sites,
    workers,
    documents,
    weeks,
    readiness: knowledge?.workers ?? [],
    slots,
    states,
    now,
  });
}

export async function adoptCompanyWide(organizationId: Types.ObjectId, siteId: Types.ObjectId): Promise<void> {
  await Employee.updateMany({ organizationId, siteId: { $exists: false }, ...SIGNED_UP_OR_IMPORTED }, { $set: { siteId } });
  await moveCompanyPlanToSite(organizationId, siteId);
}
