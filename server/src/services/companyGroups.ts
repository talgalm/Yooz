import { Types } from 'mongoose';
import { Employee, KnowledgeDocument, WeeklyActivity, type IOrganization, type ISite } from '../models';
import { departmentAudience, documentReaches, siteAudience, WHOLE_COMPANY } from './audience';
import { companyKnowledge } from './learning/knowledgeStore';
import { averageReadiness, type Readiness } from './learning/readiness';
import { nextPublication, upcomingSlots } from './weekly/slots';
import { planOf, scheduledAudiences } from './weekly/weeklyRunner';

export const LISTED_WORKER = { $or: [{ username: { $type: 'string' as const } }, { importedAt: { $exists: true } }, { siteId: { $exists: true } }] };
const SIGNED_UP_OR_IMPORTED = { $or: [{ username: { $type: 'string' as const } }, { importedAt: { $exists: true } }] };

export interface GroupSummary {
  _id: string;
  workers: number;
  units: Record<string, { workers: number; documents: number; nextAt: Date | null }>;
  documents: number;
  readiness: number | null;
  nextAt: Date | null;
}

type Placed = { siteId?: unknown; departmentId?: unknown };
type WeekRow = { audience?: string; slot: Date; status: string; publishAt?: Date | null };

export interface GroupInput {
  sites: Pick<ISite, '_id' | 'departments'>[];
  workers: Placed[];
  documents: { audience?: string; hiddenIn?: string[]; status: string }[];
  weeks: WeekRow[];
  readiness: (Placed & { readiness: Readiness })[];
  slots: Record<string, Date[]>;
  now: Date;
}

export function summarizeGroups({ sites, workers, documents, weeks, readiness, slots, now }: GroupInput): { groups: GroupSummary[]; unplaced: number } {
  const groups = sites.map((site) => {
    const id = String(site._id);
    const general = siteAudience(site._id);
    const units = [{ id, audience: general, parent: null }, ...site.departments.map((d) => ({ id: String(d._id), audience: departmentAudience(d._id), parent: general }))];
    const audiences = units.map((unit) => unit.audience);
    const own = workers.filter((w) => String(w.siteId) === id);
    const ownDocuments = documents.filter((d) => audiences.includes(d.audience ?? WHOLE_COMPANY));
    const reaching = (unit: (typeof units)[number]) => ownDocuments.filter((d) => documentReaches(d, unit.audience, unit.parent));
    const scheduled = units.filter((unit) => (slots[unit.audience]?.length ?? 0) > 0 && (reaching(unit).some((d) => d.status === 'ready') || weeks.some((w) => w.audience === unit.audience && w.status === 'planned'))).map((unit) => unit.audience);
    const nextOf = (audience: string) => (scheduled.includes(audience) ? nextPublication(slots[audience], weeks.filter((w) => w.audience === audience), now) : null);
    const next = scheduled
      .map(nextOf)
      .filter((at): at is Date => at !== null)
      .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
    return {
      _id: id,
      workers: own.length,
      units: Object.fromEntries(units.map((unit) => [unit.id, { workers: own.filter((w) => (unit.id === id ? !w.departmentId : String(w.departmentId) === unit.id)).length, documents: reaching(unit).length, nextAt: nextOf(unit.audience) }])),
      documents: ownDocuments.length,
      readiness: averageReadiness(readiness.filter((w) => String(w.siteId) === id).map((w) => w.readiness)),
      nextAt: next,
    };
  });
  return { groups, unplaced: workers.filter((w) => !w.siteId).length };
}

export async function groupSummaries(organization: Pick<IOrganization, '_id' | 'sites' | 'weeklyPlan' | 'weeklyPlans'>, now = new Date()) {
  const sites = organization.sites ?? [];
  const slots = Object.fromEntries(scheduledAudiences(organization).map((audience) => [audience, upcomingSlots(planOf(organization, audience), now)]));
  const scheduling = Object.keys(slots).length > 0;
  const [workers, documents, weeks, knowledge] = await Promise.all([
    Employee.find({ organizationId: organization._id, ...LISTED_WORKER }, { siteId: 1, departmentId: 1 }).lean(),
    KnowledgeDocument.find({ bankKey: String(organization._id) }, { audience: 1, hiddenIn: 1, status: 1 }).lean(),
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
    now,
  });
}

export async function adoptCompanyWide(organizationId: Types.ObjectId, siteId: Types.ObjectId): Promise<void> {
  const audience = siteAudience(siteId);
  await KnowledgeDocument.updateMany({ bankKey: String(organizationId), audience: WHOLE_COMPANY }, { $set: { audience } });
  await Employee.updateMany({ organizationId, siteId: { $exists: false }, ...SIGNED_UP_OR_IMPORTED }, { $set: { siteId } });
}
