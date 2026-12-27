export interface PerGameText {
  trueFalse: string;
  order: string;
  trivia: string;
  puzzle: string;
  all: string;
}

export function textFor(byType: PerGameText, gameType: string | undefined): string {
  if (!gameType) return byType.all;
  return gameType === 'order' || gameType === 'trivia' || gameType === 'puzzle' ? byType[gameType] : byType.trueFalse;
}
