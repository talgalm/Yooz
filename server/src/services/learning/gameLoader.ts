import { Types } from 'mongoose';
import { Game, type IActivity } from '../../models';
import type { GameForGrading } from './gaps';

export async function loadGames(refs: unknown[]): Promise<Map<string, GameForGrading>> {
  const ids = refs.map(String).filter((id) => Types.ObjectId.isValid(id));
  const games = await Game.find({ _id: { $in: ids } }, { type: 1, settings: 1 }).lean();
  return new Map(games.map((g) => [String(g._id), { type: g.type, settings: (g.settings ?? {}) as Record<string, unknown> }]));
}

export function testGameRefs(activity: Pick<IActivity, 'module'>): unknown[] {
  return (activity.module?.items ?? []).filter((item) => item.type === 'game').map((item) => item.ref);
}
