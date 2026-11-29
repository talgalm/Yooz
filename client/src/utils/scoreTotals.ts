export const HINT_PENALTY_ROW = 'Hint Penalty';

export function runningTotal(scores: { score: number }[], paidHints: number, hintPenalty: number, extra = 0): number {
  const earned = scores.reduce((sum, item) => sum + item.score, 0) + extra;
  return Math.max(0, earned - paidHints * hintPenalty);
}

export function stationHintPenaltyFor(leaderboardMode: string | undefined, penalty: number): number {
  return leaderboardMode === 'time' ? 0 : penalty;
}

export function firstResultPerItem<T extends { itemIndex: number }>(results: T[]): T[] {
  const seen = new Set<number>();
  return results.filter((result) => {
    if (seen.has(result.itemIndex)) return false;
    seen.add(result.itemIndex);
    return true;
  });
}
