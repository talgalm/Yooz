export interface ScoreBand {
  from: number;
  to: number;
  workers: number;
}

export interface BandColumn {
  key: number;
  from: number;
  to: number;
  workers: number;
  share: number;
}

const SMALLEST_VISIBLE_SHARE = 0.04;
const SCALE_END = 100;

export function bandColumns(bands: ScoreBand[]): { columns: BandColumn[]; tested: number } {
  const tallest = Math.max(0, ...bands.map((band) => band.workers));
  return {
    tested: bands.reduce((sum, band) => sum + band.workers, 0),
    columns: bands.map((band) => ({
      key: band.from,
      from: Math.round(band.from),
      to: Math.round(band.to),
      workers: band.workers,
      share: band.workers > 0 ? Math.max(SMALLEST_VISIBLE_SHARE, band.workers / tallest) : 0,
    })),
  };
}

export function bandEdges(bands: ScoreBand[]): number[] {
  return bands.length > 0 ? [...bands.map((band) => Math.round(band.from)), SCALE_END] : [];
}

export function scalePosition(score: number): number {
  return Math.min(SCALE_END, Math.max(0, score));
}

const EDGE_ZONE = 10;

export type LabelAnchor = 'flex-start' | 'center' | 'flex-end';

export function labelAnchor(score: number): LabelAnchor {
  const at = scalePosition(score);
  if (at < EDGE_ZONE) return 'flex-start';
  if (at > SCALE_END - EDGE_ZONE) return 'flex-end';
  return 'center';
}
