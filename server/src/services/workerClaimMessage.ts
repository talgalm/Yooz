import { outgoingMessage, type OutgoingMessage } from './learning/messages';
import type { LearningLanguage } from './learning/types';
import { textsFor } from './messageTexts';

export function claimCodeMessage(input: { language: LearningLanguage; code: string; organization: string; validMinutes: number }): OutgoingMessage {
  const { language, code, organization, validMinutes } = input;
  const t = textsFor(language);
  const lines = [t.helloAll, t.claim.yourCode(code), t.claim.enterIt(organization, validMinutes), t.ignoreIfNotAsked];
  return outgoingMessage(language, t.claim.subject(code), lines, t.claim.sms(code, validMinutes));
}
