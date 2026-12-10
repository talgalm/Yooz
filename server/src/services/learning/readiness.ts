export const HISTOGRAM_BUCKETS = 10;

export interface HistogramBucket {
  from: number;
  to: number;
  workers: number;
  focus: number;
}

export function scoreHistogram(workers: { level: number | null; focus: boolean }[]): HistogramBucket[] {
  const width = 100 / HISTOGRAM_BUCKETS;
  const buckets = Array.from({ length: HISTOGRAM_BUCKETS }, (_, index) => ({ from: index * width, to: index === HISTOGRAM_BUCKETS - 1 ? 100 : (index + 1) * width - 1, workers: 0, focus: 0 }));
  for (const worker of workers) {
    if (worker.level === null) continue;
    const bucket = buckets[Math.min(HISTOGRAM_BUCKETS - 1, Math.floor(Math.max(0, worker.level) / width))];
    bucket.workers += 1;
    if (worker.focus) bucket.focus += 1;
  }
  return buckets;
}

export interface Readiness {
  done: number;
  assigned: number;
  percent: number | null;
}

export interface PublishedWeek {
  activityId: string;
  audience: string;
  at: Date;
}

export function readinessOf(published: PublishedWeek[], worker: { audiences: string[]; joinedAt: Date }, completed: Set<string>): Readiness {
  const assigned = new Set(published.filter((week) => worker.audiences.includes(week.audience) && (week.at >= worker.joinedAt || completed.has(week.activityId))).map((week) => week.activityId));
  const done = [...assigned].filter((id) => completed.has(id)).length;
  return { done, assigned: assigned.size, percent: assigned.size > 0 ? Math.round((done / assigned.size) * 100) : null };
}

export function averageReadiness(rows: Readiness[]): number | null {
  const counted = rows.filter((row) => row.percent !== null);
  return counted.length > 0 ? Math.round(counted.reduce((sum, row) => sum + (row.percent ?? 0), 0) / counted.length) : null;
}
