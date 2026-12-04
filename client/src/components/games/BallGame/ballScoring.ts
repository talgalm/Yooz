export const BALL_ANSWER_POOL = 100;
export const BALL_BUCKET_POINTS = 2;

export function ballAnswerPoints(questionCount: number): number {
  return questionCount > 0 ? Math.floor(BALL_ANSWER_POOL / questionCount) : 0;
}

export function ballMaxScore(questionCount: number): number {
  return questionCount > 0 ? questionCount * (ballAnswerPoints(questionCount) + BALL_BUCKET_POINTS) : 0;
}
