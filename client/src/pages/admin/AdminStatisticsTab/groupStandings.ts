interface Scored {
  avgPoints: number;
}

export function rankGroups<T extends Scored>(groups: T[]): (T & { rank: number })[] {
  const sorted = [...groups].sort((a, b) => b.avgPoints - a.avgPoints);
  return sorted.map((group) => ({ ...group, rank: 1 + sorted.filter((other) => other.avgPoints > group.avgPoints).length }));
}

export function groupWinners<T extends Scored>(groups: T[]): T[] {
  const top = Math.max(0, ...groups.map((group) => group.avgPoints));
  return top > 0 ? groups.filter((group) => group.avgPoints === top) : [];
}

export const PODIUM_PLACES = 3;

export function podiumSteps<T extends Scored>(groups: T[]): (T & { rank: number })[][] {
  const steps: (T & { rank: number })[][] = [];
  for (const group of rankGroups(groups).filter((g) => g.avgPoints > 0 && g.rank <= PODIUM_PLACES)) {
    const last = steps[steps.length - 1];
    if (last && last[0].avgPoints === group.avgPoints) last.push(group);
    else steps.push([group]);
  }
  return steps;
}
