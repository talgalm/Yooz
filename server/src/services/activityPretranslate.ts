import { Activity, Station, Game, Mission } from '../models';
import { cachedTranslations, collectProse, translationsFor } from './contentTranslation';
import { whileLeased } from './leases';
import { checkStoredTranslations, riddlesOf, type Riddle } from './translationCheck';

async function translateChecked(sources: string[], lang: string, riddles: Riddle[]): Promise<number> {
  const known = await cachedTranslations(sources, lang);
  const translations = await translationsFor(sources, lang);
  await checkStoredTranslations(sources.filter((source) => !known.has(source)), lang, riddles);
  return translations.size;
}

export async function pretranslateActivity(activityId: string, langs: string[]): Promise<number> {
  const targets = langs.filter((l) => l && l !== 'he');
  if (targets.length === 0) return 0;

  const activity = await Activity.findById(activityId).lean();
  if (!activity?.module) return 0;

  const items = activity.module.items || [];
  const idsOf = (type: string) => items.filter((i) => i.type === type).map((i) => i.ref);

  const [stations, games, missions] = await Promise.all([
    Station.find({ _id: { $in: idsOf('station') } }).lean(),
    Game.find({ _id: { $in: idsOf('game') } }).lean(),
    Mission.find({ _id: { $in: idsOf('mission') } }).lean(),
  ]);

  const content = {
    name: activity.name,
    guidelines: activity.guidelines,
    module: activity.module,
    stations,
    games,
    missions,
  };

  const sources = [...collectProse(content)];
  if (sources.length === 0) return 0;

  const riddles = riddlesOf(stations);
  let translated = 0;
  for (const lang of targets) {
    translated += await whileLeased(`translate:${activityId}:${lang}`, () => translateChecked(sources, lang, riddles));
  }
  return translated;
}
