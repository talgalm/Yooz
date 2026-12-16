import type { Types } from 'mongoose';
import { Activity, Game, Organization, Station } from '../../models';
import { plainDashes } from '../../utils/plainDashes';
import { withImage } from './illustrations';
import { STATION_FORMATS } from './stationFormats';
import type { DraftActivity, DraftStation, Language } from './types';

const NAME_MIN = 2;
const NAME_MAX = 100;

const END_TITLE: Record<Language, string> = { he: 'כל הכבוד!', en: 'Well done!' };
const KIND_NAME: Record<Language, Record<DraftStation['kind'], string>> = {
  he: { trivia: 'טריוויה', trueFalse: 'נכון או לא נכון', order: 'סידור', ballGame: 'משחק כדור', text: 'הסבר', riddle: 'חידה', enteringText: 'שאלה פתוחה', feedback: 'משוב', photoTask: 'משימת צילום' },
  en: { trivia: 'Trivia', trueFalse: 'True or false', order: 'Ordering', ballGame: 'Ball game', text: 'Explanation', riddle: 'Riddle', enteringText: 'Open question', feedback: 'Feedback', photoTask: 'Photo mission' },
};

export function safeName(name: string, fallback: string): string {
  const cleaned = plainDashes(name.trim()).slice(0, NAME_MAX);
  return cleaned.length >= NAME_MIN ? cleaned : fallback;
}

export interface BuiltItem {
  type: 'game' | 'station';
  ref: Types.ObjectId;
}

export interface CreatedDocuments {
  games: Types.ObjectId[];
  stations: Types.ObjectId[];
  activities: Types.ObjectId[];
}

export function noDocuments(): CreatedDocuments {
  return { games: [], stations: [], activities: [] };
}

export async function removeDocuments(created: CreatedDocuments): Promise<void> {
  await Promise.all([
    created.games.length && Game.deleteMany({ _id: { $in: created.games } }),
    created.stations.length && Station.deleteMany({ _id: { $in: created.stations } }),
    created.activities.length && Activity.deleteMany({ _id: { $in: created.activities } }),
  ]);
}

export async function buildStation(station: DraftStation, createdByEmail: string, language: Language, created: CreatedDocuments = noDocuments()): Promise<BuiltItem> {
  const format = STATION_FORMATS[station.kind];
  const name = safeName(station.title, KIND_NAME[language][station.kind]);
  const settings = withImage(station.kind, format.toSettings(station.content), station.imageUrl);
  if (format.docType === 'game') {
    const game = await Game.create({ name, type: format.modelType, settings, createdByEmail, tags: ['ai'] });
    created.games.push(game._id);
    return { type: 'game', ref: game._id };
  }
  const doc = await Station.create({
    name,
    type: format.modelType,
    description: plainDashes(station.description.trim()),
    settings,
    createdByEmail,
    tags: ['ai'],
  });
  created.stations.push(doc._id);
  return { type: 'station', ref: doc._id };
}

export function popupsFor(draft: DraftActivity, language: Language) {
  const popups = [];
  if (draft.intro.trim()) {
    popups.push({ title: safeName(draft.title, END_TITLE[language]), contentType: 'text', text: plainDashes(draft.intro.trim()), trigger: { point: 'afterLogin' }, enabled: true });
  }
  if (draft.outro.trim()) {
    popups.push({ title: END_TITLE[language], contentType: 'text', text: plainDashes(draft.outro.trim()), trigger: { point: 'endOfActivity' }, enabled: true });
  }
  return popups;
}

export async function saveDraftActivity(draft: DraftActivity, createdByEmail: string, language: Language, created: CreatedDocuments = noDocuments(), organizationId: Types.ObjectId | null = null): Promise<Types.ObjectId> {
  const items: BuiltItem[] = [];
  for (const station of draft.stations) items.push(await buildStation(station, createdByEmail, language, created));
  const theme = organizationId ? (await Organization.findById(organizationId, { activityTheme: 1 }).lean())?.activityTheme : undefined;
  const activity = await Activity.create({
    name: safeName(draft.title, language === 'he' ? 'פעילות חדשה' : 'New activity'),
    status: 'preview',
    loginFields: ['name'],
    connectionType: 'single',
    groups: [],
    module: { type: 'story', items, popups: popupsFor(draft, language), ...(theme && { theme }) },
    ...(language !== 'he' && { languages: [language], defaultLanguage: language }),
    ...(organizationId && { organizationId }),
    createdByEmail,
  });
  created.activities.push(activity._id);
  return activity._id;
}
