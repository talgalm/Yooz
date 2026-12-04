import { normalizeForCompare } from '../aiAgent/stationFormats';
import type { GameForGrading } from './gaps';
import { MAX_LESSON_MEDIA, type LessonMedia, type MediaKind, type TopicMedia } from './types';

const VIDEO_URL = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;
const IMAGE_URL = /\.(png|jpe?g|gif|webp|avif|svg)(\?|#|$)/i;
const YOUTUBE = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i;

export function mediaKindOf(url: string): MediaKind | null {
  if (!/^https?:\/\//i.test(url)) return null;
  if (YOUTUBE.test(url) || VIDEO_URL.test(url)) return 'video';
  if (IMAGE_URL.test(url)) return 'image';
  return null;
}

export function youtubeId(url: string): string | null {
  return YOUTUBE.exec(url)?.[5] ?? null;
}

export function topicsMatch(a: string, b: string): boolean {
  const x = normalizeForCompare(a);
  const y = normalizeForCompare(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x));
}

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function questionMediaOf(games: Map<string, GameForGrading>, topicByKey: Map<string, string> = new Map()): LessonMedia[] {
  const found: LessonMedia[] = [];
  for (const [gameId, game] of games) {
    if (game.type !== 'trivia' && game.type !== 'ballGame') continue;
    for (const [index, question] of list(game.settings.questions).entries()) {
      const topic = text(question.topic) || topicByKey.get(`${gameId}:${index}`) || '';
      const caption = text(question.text).slice(0, 140);
      const urls = [text(question.media)];
      const popup = question.successPopup && typeof question.successPopup === 'object' ? question.successPopup as Record<string, unknown> : null;
      if (popup?.contentType === 'image') urls.push(text(popup.image));
      if (popup?.contentType === 'video') urls.push(text(popup.video));
      for (const url of urls) {
        const kind = url ? mediaKindOf(url) : null;
        if (kind) found.push({ kind, url, ...(caption && { caption }), ...(topic && { topic }) });
      }
    }
  }
  return found;
}

export function pickLessonMedia(input: { weakTopics: string[]; topicMedia: TopicMedia[]; questionMedia: LessonMedia[]; max?: number }): LessonMedia[] {
  const max = input.max ?? MAX_LESSON_MEDIA;
  const matches = (topic: string | undefined) => Boolean(topic) && input.weakTopics.some((weak) => topicsMatch(weak, topic as string));
  const chosen: LessonMedia[] = [];
  const seen = new Set<string>();
  const add = (item: LessonMedia) => {
    if (chosen.length >= max || seen.has(item.url)) return;
    seen.add(item.url);
    chosen.push(item);
  };
  for (const item of input.topicMedia) {
    if (matches(item.topic)) add({ kind: item.kind, url: item.url, topic: item.topic, ...(item.caption && { caption: item.caption }) });
  }
  for (const item of input.questionMedia) {
    if (matches(item.topic)) add(item);
  }
  return chosen;
}
