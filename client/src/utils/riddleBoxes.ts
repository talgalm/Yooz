const BOX = 38;
export const LETTER_GAP = 5;
export const WORD_GAP = 10;
const FITS_ONE_ROW = 9;

export function answerWords(answer: string): string[] {
  return answer.split(' ').filter(Boolean);
}

export function widestRow(wordLengths: number[]): { letters: number; gaps: number } {
  const letters = wordLengths.reduce((sum, length) => sum + length, 0);
  const spaces = Math.max(0, wordLengths.length - 1);
  if (letters + spaces <= FITS_ONE_ROW) {
    return { letters: Math.max(1, letters), gaps: (letters - wordLengths.length) * LETTER_GAP + spaces * WORD_GAP };
  }
  const longest = Math.max(...wordLengths);
  return { letters: longest, gaps: (longest - 1) * LETTER_GAP };
}

export function letterBoxWidth(wordLengths: number[]): string {
  const { letters, gaps } = widestRow(wordLengths);
  return `min(${BOX}px, calc((100cqw - ${gaps + 1}px) / ${letters}))`;
}
