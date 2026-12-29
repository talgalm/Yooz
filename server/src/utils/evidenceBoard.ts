import type { IEvidence, IEvidenceBoard, IEvidencePage, IEvidenceSuspect } from '../models';

export const EVIDENCE_PAGES_MAX = 4;
export const EVIDENCE_SUSPECTS_MAX = 12;
export const EVIDENCE_MAX = 200;
const NAME_MAX = 80;
const TITLE_MAX = 160;
const TEXT_MAX = 5000;
const URL_MAX = 2000;
const ID_SHAPE = /^[\w-]{1,40}$/;

type Raw = Record<string, unknown>;

function rawList(value: unknown, max: number): Raw[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((entry): entry is Raw => {
    const id = entry && typeof entry === 'object' ? (entry as Raw).id : undefined;
    if (typeof id !== 'string' || !ID_SHAPE.test(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0, max);
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function optional<K extends string>(key: K, value: string): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Partial<Record<K, string>>) : {};
}

export function sanitizeEvidenceBoard(raw: unknown, itemCount: number): IEvidenceBoard | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const board = raw as Raw;
  const suspects = rawList(board.suspects, EVIDENCE_SUSPECTS_MAX).map((s): IEvidenceSuspect => ({
    id: s.id as string,
    name: cleanText(s.name, NAME_MAX),
    ...optional('role', cleanText(s.role, NAME_MAX)),
    ...optional('image', cleanText(s.image, URL_MAX)),
    gender: s.gender === 'female' ? 'female' : 'male',
  }));
  const pages = rawList(board.pages, EVIDENCE_PAGES_MAX).map((p): IEvidencePage => ({
    id: p.id as string,
    title: cleanText(p.title, NAME_MAX),
  }));
  const evidence = rawList(board.evidence, EVIDENCE_MAX).map((e): IEvidence => {
    const page = pages.find((p) => p.id === e.page)?.id;
    const about = Array.isArray(e.suspects) ? suspects.filter((s) => (e.suspects as unknown[]).includes(s.id)).map((s) => s.id) : [];
    const itemIndex = e.itemIndex as number;
    return {
      id: e.id as string,
      title: cleanText(e.title, TITLE_MAX),
      ...optional('text', cleanText(e.text, TEXT_MAX)),
      ...optional('image', cleanText(e.image, URL_MAX)),
      ...optional('source', cleanText(e.source, TITLE_MAX)),
      ...(Number.isInteger(itemIndex) && itemIndex >= 0 && itemIndex < itemCount && { itemIndex }),
      ...(page ? { page } : about.length > 0 && { suspects: about }),
    };
  });
  if (suspects.length === 0 && pages.length === 0 && evidence.length === 0) return undefined;
  return { enabled: board.enabled === true, suspects, pages, evidence };
}

export function servedEvidenceBoard(board: IEvidenceBoard | undefined, served: number[]): Omit<IEvidenceBoard, 'enabled'> | undefined {
  if (!board?.enabled) return undefined;
  const suspects = board.suspects.filter((s) => s.name);
  const pages = board.pages.filter((p) => p.title);
  const suspectIds = new Set(suspects.map((s) => s.id));
  const pageIds = new Set(pages.map((p) => p.id));
  const evidence = board.evidence.flatMap(({ id, title, text, image, source, itemIndex, page, suspects: about }): IEvidence[] => {
    const position = itemIndex === undefined || itemIndex === null ? -1 : served.indexOf(itemIndex);
    const known = (about ?? []).filter((s) => suspectIds.has(s));
    const onPage = page && pageIds.has(page) ? page : undefined;
    if (position === -1 || !title || (!onPage && known.length === 0)) return [];
    return [{ id, title, text, image, source, itemIndex: position, ...(onPage ? { page: onPage } : { suspects: known }) }];
  });
  if (suspects.length === 0 && pages.length === 0) return undefined;
  return {
    suspects: suspects.map(({ id, name, role, image, gender }) => ({ id, name, role, image, gender })),
    pages: pages.map(({ id, title }) => ({ id, title })),
    evidence,
  };
}
