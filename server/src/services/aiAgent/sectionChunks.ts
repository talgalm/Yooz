import type { TextSection } from './extraction';

export const SECTION_CHUNK_WORDS = 150;
const TINY_WORDS = 30;
const MIN_MARKS = 5;
const MARKS_PER_THOUSAND_WORDS = 8;
const TITLE_CHARS = 80;

const SECTION_START = /^(?!.*\.{4})(\d{1,3}[א-ת]?\.(?=[\s(]|$)|(פרק|סימן)\s+[א-ת]{1,3}['׳](?=[\s:–-]|$)|(שאלה|question)\s*:|(chapter|article|section)\s+(\d+|[ivx]+)\b)/i;
const DEFINITION_START = /^["”“״][^"”“״]{1,80}["”“״]\s*(\([^)]{1,40}\)\s*)?[-–—]/;
const ITEM_START = /^\([א-ת\d]{1,3}\)(?=\s|$)/;
const NUMBER_ONLY = /^\d{1,3}[א-ת]?\.$/;

interface Line {
  text: string;
  page: number | null;
  heading: string;
  words: number;
  continues?: boolean;
}

interface Piece {
  lines: Line[];
  title: string;
}

export interface SectionChunk {
  text: string;
  page: number | null;
  heading: string;
}

function countWords(lines: Line[]): number {
  return lines.reduce((sum, line) => sum + line.words, 0);
}

function linesOf(sections: TextSection[]): Line[] {
  return sections.flatMap(({ text, page, heading }) => text.split('\n').map((raw) => raw.trim()).filter(Boolean)
    .map((line) => ({ text: line, page, heading, words: line.split(/\s+/).length })));
}

const SENTENCE_END = /(?<=[.!?;:׃])\s+/;

export function sentencePieces(text: string, maxWords = SECTION_CHUNK_WORDS): string[] {
  const pieces: string[][] = [[]];
  for (const sentence of text.split(SENTENCE_END)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (pieces[pieces.length - 1].length + words.length > maxWords) pieces.push([]);
    for (const word of words) {
      if (pieces[pieces.length - 1].length >= maxWords) pieces.push([]);
      pieces[pieces.length - 1].push(word);
    }
  }
  return pieces.filter((piece) => piece.length > 0).map((piece) => piece.join(' '));
}

function withLongLinesSplit(lines: Line[]): Line[] {
  return lines.flatMap((line) => (line.words <= SECTION_CHUNK_WORDS
    ? [line]
    : sentencePieces(line.text).map((text, i) => ({ ...line, text, words: text.split(/\s+/).length, continues: i > 0 }))));
}

export function isSectioned(sections: TextSection[]): boolean {
  const lines = linesOf(sections);
  const marks = lines.filter((line) => SECTION_START.test(line.text) || DEFINITION_START.test(line.text)).length;
  return marks >= MIN_MARKS && marks * 1000 >= countWords(lines) * MARKS_PER_THOUSAND_WORDS;
}

function splitAt(lines: Line[], starts: (line: Line, previous: Line) => boolean): Line[][] {
  const groups: Line[][] = [];
  lines.forEach((line, i) => {
    if (i === 0 || starts(line, lines[i - 1])) groups.push([]);
    groups[groups.length - 1].push(line);
  });
  return groups;
}

function titleOf(lines: Line[]): string {
  if (!SECTION_START.test(lines[0].text)) return '';
  const title = NUMBER_ONLY.test(lines[0].text) && lines[1] ? `${lines[0].text} ${lines[1].text}` : lines[0].text;
  return title.slice(0, TITLE_CHARS);
}

function byWords(lines: Line[]): Line[][] {
  const groups: Line[][] = [];
  let words = 0;
  for (const line of lines) {
    if (groups.length === 0 || words + line.words > SECTION_CHUNK_WORDS) {
      groups.push([]);
      words = 0;
    }
    groups[groups.length - 1].push(line);
    words += line.words;
  }
  return groups;
}

function piecesOf(unit: Line[]): Piece[] {
  const title = titleOf(unit);
  if (countWords(unit) <= SECTION_CHUNK_WORDS) return [{ lines: unit, title }];
  const splitters = [DEFINITION_START, ITEM_START];
  let groups = [unit];
  for (const splitter of splitters) {
    groups = groups.flatMap((group) => (countWords(group) <= SECTION_CHUNK_WORDS ? [group] : splitAt(group, (line) => splitter.test(line.text))));
  }
  return groups.flatMap((group) => (countWords(group) <= SECTION_CHUNK_WORDS ? [group] : byWords(group))).map((lines) => ({ lines, title }));
}

export function sectionChunks(sections: TextSection[]): SectionChunk[] {
  const units = splitAt(withLongLinesSplit(linesOf(sections)), (line, previous) => (!line.continues && SECTION_START.test(line.text)) || line.heading !== previous.heading);
  const chunks: Piece[] = [];
  for (const piece of units.flatMap(piecesOf)) {
    const last = chunks.at(-1);
    const sameSection = last?.title === piece.title;
    const fits = last && !DEFINITION_START.test(piece.lines[0].text) && last.lines[0].heading === piece.lines[0].heading
      && countWords(last.lines) + countWords(piece.lines) <= SECTION_CHUNK_WORDS
      && (sameSection || countWords(last.lines) <= TINY_WORDS);
    if (fits) {
      last.lines = [...last.lines, ...piece.lines];
      if (!sameSection) last.title = '';
    } else {
      chunks.push({ ...piece });
    }
  }
  return chunks.map(({ lines, title }) => ({
    text: lines.map((line) => line.text).join(' '),
    page: lines[0].page,
    heading: lines[0].heading || title,
  }));
}
