import type { TextSection } from './extraction';
import { isSectioned, sectionChunks } from './sectionChunks';

export interface Chunk {
  index: number;
  text: string;
  page: number | null;
  heading: string;
}

export const CHUNK_WORDS = 400;
const OVERLAP_WORDS = 40;

function words(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

export function chunkSections(sections: TextSection[], chunkWords = CHUNK_WORDS, overlapWords = OVERLAP_WORDS): Chunk[] {
  if (isSectioned(sections)) return sectionChunks(sections).map((chunk, index) => ({ index, ...chunk }));
  const chunks: Chunk[] = [];
  let buffer: string[] = [];
  let freshWords = 0;
  let page: number | null = null;
  let heading = '';

  const emit = () => {
    if (freshWords === 0) return;
    chunks.push({ index: chunks.length, text: buffer.join(' '), page, heading });
    buffer = overlapWords > 0 ? buffer.slice(-overlapWords) : [];
    freshWords = 0;
  };

  for (const section of sections) {
    const sectionWords = words(section.text);
    if (sectionWords.length === 0) continue;
    if (section.heading !== heading) {
      emit();
      buffer = [];
    }
    if (freshWords === 0) {
      page = section.page;
      heading = section.heading;
    }
    for (const word of sectionWords) {
      buffer.push(word);
      freshWords += 1;
      if (buffer.length >= chunkWords) {
        emit();
        page = section.page;
        heading = section.heading;
      }
    }
  }
  emit();
  return chunks;
}

export function wordCount(text: string): number {
  return words(text).length;
}
