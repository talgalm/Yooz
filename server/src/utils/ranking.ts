export interface GroupMemberScore {
  group?: string | null;
  totalScore?: unknown;
}

export interface GroupTotals {
  name: string;
  total: number;
  scoredCount: number;
  memberCount: number;
}

export interface GroupStanding {
  rank: number;
  name: string;
  averageScore: number;
  totalScore: number;
  memberCount: number;
  scoredCount: number;
}

export function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

export function rankWith<T>(items: T[], compare: (a: T, b: T) => number): (T & { rank: number })[] {
  const sorted = [...items].sort(compare);
  return sorted.map((item) => ({ ...item, rank: 1 + sorted.filter((other) => compare(other, item) < 0).length }));
}

export function withSharedRanks<T>(items: T[], score: (item: T) => number): (T & { rank: number })[] {
  return rankWith(items, (a, b) => score(b) - score(a));
}

export interface PointsAndTime {
  score: number;
  durationMs?: number;
}

export function comparePointsThenTime(a: PointsAndTime, b: PointsAndTime): number {
  if (b.score !== a.score) return b.score - a.score;
  const aTime = typeof a.durationMs === 'number' && a.durationMs > 0 ? a.durationMs : Number.POSITIVE_INFINITY;
  const bTime = typeof b.durationMs === 'number' && b.durationMs > 0 ? b.durationMs : Number.POSITIVE_INFINITY;
  if (aTime === bTime) return 0;
  return aTime < bTime ? -1 : 1;
}

export function rankGroupTotals(rows: GroupTotals[]): GroupStanding[] {
  const standings = rows.map((row) => ({
    name: row.name,
    averageScore: row.scoredCount > 0 ? roundToTenth(row.total / row.scoredCount) : 0,
    totalScore: roundToTenth(row.total),
    memberCount: row.memberCount,
    scoredCount: row.scoredCount,
  }));
  return withSharedRanks(standings, (group) => group.averageScore);
}

function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function rankGroupsByAverage(members: GroupMemberScore[], presetGroups: string[] = []): GroupStanding[] {
  const totals = new Map<string, GroupTotals>();
  for (const name of presetGroups) totals.set(name, { name, total: 0, scoredCount: 0, memberCount: 0 });
  for (const member of members) {
    if (!member.group) continue;
    const entry = totals.get(member.group) ?? { name: member.group, total: 0, scoredCount: 0, memberCount: 0 };
    entry.memberCount += 1;
    if (isScore(member.totalScore)) {
      entry.total += member.totalScore;
      entry.scoredCount += 1;
    }
    totals.set(member.group, entry);
  }
  return rankGroupTotals([...totals.values()]);
}
