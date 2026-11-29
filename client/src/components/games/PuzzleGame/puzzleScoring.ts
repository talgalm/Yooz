export interface PuzzleScoringSettings {
  basePoints?: number;
  speedBonusMax?: number;
  timeLimitSeconds?: number;
}

export interface PuzzleRules {
  basePoints: number;
  speedBonusMax: number;
  timeTargetSeconds: number;
}

export const PUZZLE_DEFAULTS: PuzzleRules = { basePoints: 100, speedBonusMax: 50, timeTargetSeconds: 300 };

const points = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

export function puzzleRules(scoring?: PuzzleScoringSettings): PuzzleRules {
  const target = scoring?.timeLimitSeconds;
  return {
    basePoints: points(scoring?.basePoints, PUZZLE_DEFAULTS.basePoints),
    speedBonusMax: points(scoring?.speedBonusMax, PUZZLE_DEFAULTS.speedBonusMax),
    timeTargetSeconds: typeof target === 'number' && target > 0 ? target : PUZZLE_DEFAULTS.timeTargetSeconds,
  };
}

export function puzzleSpeedBonus(rules: PuzzleRules, elapsedSeconds: number): number {
  const share = Math.max(0, 1 - elapsedSeconds / rules.timeTargetSeconds);
  return Math.round(share * rules.speedBonusMax);
}

export function puzzleScore(rules: PuzzleRules, elapsedSeconds: number): number {
  return rules.basePoints + puzzleSpeedBonus(rules, elapsedSeconds);
}

export function puzzleMaxScore(rules: PuzzleRules): number {
  return rules.basePoints + rules.speedBonusMax;
}
