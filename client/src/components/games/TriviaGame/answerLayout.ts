const LONGEST_ANSWER = 24;
const LONGEST_WORD = 10;

export function fitSideBySide(answers: string[]): boolean {
  return answers.length > 2 && answers.every((answer) => (
    answer.trim().length <= LONGEST_ANSWER
    && answer.split(/\s+/).every((word) => word.length <= LONGEST_WORD)
  ));
}
