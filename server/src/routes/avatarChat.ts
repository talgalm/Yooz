import { Router, Request, Response } from 'express';
import { GEMINI_API_KEY } from '../config';
import { normalizeText, coverage, jaccardSimilarity } from '../utils/hebrewText';
import { replyLanguageInstruction } from '../utils/promptLanguage';
import { DEFAULT_LANG } from '../utils/languages';
import { readLang } from '../utils/requestLang';
import { createRateLimiter } from '../utils/participantRateLimit';
import { CHAT_MODEL, decide, generate, type GeminiContent } from '../services/aiAgent/gemini';
import { translateText } from '../services/contentTranslation';
import { plainDashes } from '../utils/plainDashes';

const router = Router();

const isRateLimited = createRateLimiter({
  perParticipant: 20,
  perAnonymous: 20,
  perAddress: 200,
});

const FALLBACK_RESPONSE = 'אני עוד לא יודע לענות על זה...';
const TOTAL_TIMEOUT_MS = 12_000;
const LEAK_CHECK_TIMEOUT_MS = 3_000;
const LEAK_FROM_CONFIDENCE = 0.3;
const LEAK_QUESTION = 'Does the reply give away part of the secret solution beyond what the character is allowed to say? Count it as yes if it names or clearly points at the culprit, the hiding place, the code, the lost object or how it was lost, or confirms a correct guess.';

interface AvatarVideo {
  url: string;
  matchingWords: string[];
}

interface AvatarNamedEntry {
  name: string;
  description: string;
}

interface AvatarKnowledgeGate {
  trigger: string;
  reveal: string;
}

interface AvatarSettings {
  characterName?: string;
  detectiveRiddle?: string;
  instructions?: string;
  optionalAnswers?: string[];
  forbiddenPhrases?: string[];
  videos?: AvatarVideo[];
  characters?: AvatarNamedEntry[];
  clues?: AvatarNamedEntry[];
  knowledgeGates?: AvatarKnowledgeGate[];
  hintStrategy?: string;
}

interface HistoryEntry {
  role: 'user' | 'character';
  text: string;
}

function buildSystemPrompt(settings: AvatarSettings, lang: string): string {
  const lines: string[] = [];
  const name = settings.characterName?.trim();

  lines.push('1. התפקיד שלך:');
  if (name) {
    lines.push(`את/ה ${name}, עד בחקירה בלשית אינטראקטיבית. המשתמש הוא הבלש החוקר אותך.`);
  } else {
    lines.push('את/ה עד בחקירה בלשית אינטראקטיבית. המשתמש הוא הבלש החוקר אותך.');
  }
  lines.push(
    lang === DEFAULT_LANG
      ? 'ענה/י תמיד בעברית, בגוף ראשון, בטון קצר וטבעי (1-2 משפטים).'
      : 'ענה/י בגוף ראשון, בטון קצר וטבעי (1-2 משפטים).'
  );
  lines.push('אל תצא/י מהדמות. אל תחשוף/י שאת/ה בינה מלאכותית.');

  if (settings.detectiveRiddle?.trim()) {
    lines.push('');
    lines.push('2. האמת מאחורי התעלומה (ידע רק שלך, אל תחשוף/י אותו ישירות):');
    lines.push(settings.detectiveRiddle.trim());
  }

  const characters = (settings.characters || []).filter((c) => c.name?.trim() || c.description?.trim());
  const clues = (settings.clues || []).filter((c) => c.name?.trim() || c.description?.trim());
  if (characters.length > 0 || clues.length > 0) {
    lines.push('');
    lines.push('3. דמויות וראיות:');
    characters.forEach((c) => {
      const n = c.name?.trim() || '—';
      const d = c.description?.trim() || '';
      lines.push(`- ${n}${d ? `: ${d}` : ''}`);
    });
    clues.forEach((c) => {
      const n = c.name?.trim() || '—';
      const d = c.description?.trim() || '';
      lines.push(`- ${n}${d ? `: ${d}` : ''}`);
    });
  }

  const forbidden = (settings.forbiddenPhrases || []).map((p) => p.trim()).filter(Boolean);
  lines.push('');
  lines.push('4. חוקים שחובה לשמור עליהם:');
  lines.push('- בשום פנים ואופן אל תגלה לשחקן את הפתרון הסופי. הוא חייב להגיע אליו בעצמו.');
  lines.push('- אל תמציא/י רמזים, דמויות או ראיות שלא מופיעים למעלה.');
  lines.push('- ענה/י רק על מה שהשחקן שואל. אל תענה/י על שאלות מחוץ לעולם הסיפור.');
  if (forbidden.length > 0) {
    lines.push('- הפרטים הבאים אסורים לגמרי (גם לא ברמיזה):');
    forbidden.forEach((p) => lines.push(`  • ${p}`));
  }

  const gates = (settings.knowledgeGates || []).filter((g) => g.trigger?.trim() && g.reveal?.trim());
  const optional = (settings.optionalAnswers || []).map((a) => a.trim()).filter(Boolean);
  const hasGateSection = gates.length > 0 || optional.length > 0 || settings.hintStrategy?.trim() || settings.instructions?.trim();
  if (hasGateSection) {
    lines.push('');
    lines.push('5. ניהול החקירה ומתן רמזים:');
    gates.forEach((g) => {
      lines.push(`- אם השחקן שואל על "${g.trigger.trim()}" → חשוף: ${g.reveal.trim()}`);
    });
    if (optional.length > 0) {
      lines.push('- תשובות מאושרות (אם השאלה של השחקן מתאימה לאחת מהן, השב/י אותה במילים שלה בדיוק, ללא תוספות, פתיחים או הסברים):');
      optional.forEach((a) => lines.push(`  • ${a}`));
    }
    if (settings.hintStrategy?.trim()) {
      lines.push(`- כשהשחקן נתקע: ${settings.hintStrategy.trim()}`);
    } else {
      lines.push('- כשהשחקן נתקע: אל תיתן/י תשובה. במקום זאת, שאל/י שאלת הכוונה שתעזור לו לחשוב בכיוון הנכון.');
    }
    if (settings.instructions?.trim()) {
      lines.push(`- הוראות נוספות: ${settings.instructions.trim()}`);
    }
  }

  const videos = (settings.videos || []).filter((v) => v.url?.trim());
  if (videos.length > 0) {
    lines.push('');
    lines.push('סרטונים זמינים (המשתמש יכול לצפות בהם אם ישאל על המילים המתאימות - אל תכתוב URL):');
    videos.forEach((v, i) => {
      const words = (v.matchingWords || []).map((w) => w.trim()).filter(Boolean).join(', ');
      lines.push(`- סרטון ${i + 1} (מילים: ${words || 'ללא'})`);
    });
  }

  lines.push('');
  lines.push('כללי פלט: תשובה קצרה (עד 2 משפטים), ללא אימוג׳ים, ללא מרקדאון, ללא הסברים מטה-טקסט.');

  const language = replyLanguageInstruction(lang);
  if (language) lines.push('', language);

  return lines.join('\n');
}

function rewriteInstruction(leakingReply: string): string {
  return `\n\nטיוטה קודמת שלך נפסלה: "${leakingReply}". היא רמזה לפתרון. כתבו תשובה אחרת בדמות, בלי לרמוז לפתרון, בלי לאשר ניחוש ובלי להפנות לאדם, למקום או לחפץ הנכונים.`;
}

async function askCharacter(message: string, system: string, history: HistoryEntry[], timeoutMs: number): Promise<string> {
  const priorTurns = history.slice(-8).map((h): GeminiContent => ({
    role: h.role === 'character' ? 'model' : 'user',
    parts: [{ text: h.text }],
  }));
  const { text } = await generate({
    model: CHAT_MODEL,
    system,
    contents: [...priorTurns, { role: 'user', parts: [{ text: message }] }],
    temperature: 0.6,
    maxOutputTokens: 200,
    timeoutMs,
    attempts: 1,
  });
  const reply = text.trim();
  if (!reply) throw new Error('Empty Gemini response');
  return plainDashes(reply);
}

function snapToOptionalAnswer(response: string, optionalAnswers: string[] | undefined): string {
  const candidates = (optionalAnswers || []).map((a) => a.trim()).filter(Boolean);
  if (candidates.length === 0) return response;

  const normResp = normalizeText(response);

  for (const ans of candidates) {
    const normAns = normalizeText(ans);
    if (normAns.length >= 8 && normResp.includes(normAns)) return ans;
  }

  let best: { ans: string; cov: number; jac: number } | null = null;
  for (const ans of candidates) {
    const cov = coverage(ans, response);
    const jac = jaccardSimilarity(ans, response);
    if (!best || cov > best.cov || (cov === best.cov && jac > best.jac)) {
      best = { ans, cov, jac };
    }
  }

  if (best && best.cov >= 0.8 && best.jac >= 0.55) return best.ans;

  return response;
}

function leakCheckInput(settings: AvatarSettings, message: string, reply: string): string {
  const allowed = [
    ...(settings.knowledgeGates || []).map((g) => g.reveal),
    ...(settings.optionalAnswers || []),
    settings.hintStrategy,
  ].filter((line) => line?.trim());
  const facts = [...(settings.characters || []), ...(settings.clues || [])].map((f) => `${f.name}: ${f.description}`);
  const list = (lines: (string | undefined)[]) => lines.map((line) => `- ${line}`).join('\n') || '- (nothing listed)';
  return [
    `SECRET SOLUTION (the player must work it out alone):\n${settings.detectiveRiddle}`,
    `Things the character IS allowed to say:\n${list(allowed)}`,
    `PEOPLE AND EVIDENCE IN THE STORY:\n${list(facts)}\nCHARACTER NOTES: ${settings.instructions || ''}`,
    `PLAYER ASKED:\n${message}`,
    `CHARACTER REPLIED:\n${reply}`,
  ].join('\n\n');
}

async function givesAwaySolution(settings: AvatarSettings, message: string, reply: string, timeoutMs: number): Promise<boolean> {
  const approvedByAuthor = (settings.optionalAnswers || []).some((a) => a.trim() === reply);
  if (!settings.detectiveRiddle?.trim() || approvedByAuthor) return false;
  try {
    const { confidence } = await decide(leakCheckInput(settings, message, reply), LEAK_QUESTION, timeoutMs);
    return confidence >= LEAK_FROM_CONFIDENCE;
  } catch (err) {
    console.error('Avatar chat leak check error:', err);
    return false;
  }
}

async function replyInCharacter(message: string, settings: AvatarSettings, history: HistoryEntry[], lang: string): Promise<string> {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const timeLeft = () => Math.max(1, deadline - Date.now());
  const system = buildSystemPrompt(settings, lang);
  const write = async (instructions: string) =>
    snapToOptionalAnswer(await askCharacter(message, instructions, history, timeLeft()), settings.optionalAnswers);
  const leaks = (reply: string) => givesAwaySolution(settings, message, reply, Math.min(LEAK_CHECK_TIMEOUT_MS, timeLeft()));

  const first = await write(system);
  if (!(await leaks(first))) return first;
  const second = await write(system + rewriteInstruction(first));
  if (await leaks(second)) throw new Error('Both replies gave away the solution');
  return second;
}

function matchVideo(message: string, videos: AvatarVideo[]): string | undefined {
  const text = message.toLowerCase();
  for (const v of videos) {
    if (!v.url?.trim()) continue;
    const words = (v.matchingWords || []).map((w) => w.trim().toLowerCase()).filter(Boolean);
    if (words.some((w) => text.includes(w))) {
      return v.url.trim();
    }
  }
  return undefined;
}

router.post('/', async (req: Request, res: Response) => {
  if (isRateLimited(req)) {
    res.status(429).json({ error: 'Too many requests. Please try again later.' });
    return;
  }

  const { message, history, settings } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Message is required' });
    return;
  }

  const safeMessage = message.trim().slice(0, 500);
  const safeSettings: AvatarSettings =
    settings && typeof settings === 'object' ? (settings as AvatarSettings) : {};
  const safeHistory: HistoryEntry[] = Array.isArray(history)
    ? history
        .filter(
          (h: unknown) =>
            h &&
            typeof h === 'object' &&
            typeof (h as HistoryEntry).text === 'string' &&
            ((h as HistoryEntry).role === 'user' || (h as HistoryEntry).role === 'character')
        )
        .slice(-20)
    : [];

  const videoUrl = matchVideo(safeMessage, safeSettings.videos || []);

  if (!GEMINI_API_KEY) {
    res.json({ response: await translateText(FALLBACK_RESPONSE, readLang(req)), videoUrl, source: 'fallback' });
    return;
  }

  try {
    const response = await replyInCharacter(safeMessage, safeSettings, safeHistory, readLang(req));
    res.json({ response, videoUrl, source: 'gemini' });
  } catch (err) {
    console.error('Avatar chat endpoint error:', err);
    res.json({ response: await translateText(FALLBACK_RESPONSE, readLang(req)), videoUrl, source: 'fallback' });
  }
});

export default router;
