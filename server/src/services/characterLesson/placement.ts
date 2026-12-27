import type { Types } from 'mongoose';
import type { IModuleConfig, IModuleItem, IPopupMessage } from '../../models/Activity';

export type NumberedModule = Pick<IModuleConfig, 'items' | 'popups' | 'groupOrders' | 'routes'>;

type NewPlace = (index: number) => number | null;

function movedPopup(popup: IPopupMessage, placeOf: NewPlace): IPopupMessage[] {
  const { itemIndex } = popup.trigger;
  if (typeof itemIndex !== 'number') return [popup];
  const place = placeOf(itemIndex);
  return place === null ? [] : [{ ...popup, trigger: { ...popup.trigger, itemIndex: place } }];
}

function renumbered(module: NumberedModule, items: IModuleItem[], placeOf: NewPlace, first: number[]): Record<string, unknown> {
  const { popups, groupOrders, routes } = module;
  const moved = (order: number[]) => [...first, ...order.flatMap((index) => placeOf(index) ?? [])];
  return {
    'module.items': items,
    ...(popups && { 'module.popups': popups.flatMap((popup) => movedPopup(popup, placeOf)) }),
    ...(groupOrders && { 'module.groupOrders': Object.fromEntries(Object.entries(groupOrders).map(([group, order]) => [group, moved(order)])) }),
    ...(routes && { 'module.routes': routes.map((route) => ({ ...route, order: moved(route.order) })) }),
  };
}

export function withStationFirst(module: NumberedModule, ref: Types.ObjectId): Record<string, unknown> {
  return renumbered(module, [{ type: 'station', ref }, ...module.items], (index) => index + 1, [0]);
}

export function withoutItem(module: NumberedModule, position: number): Record<string, unknown> {
  const placeOf = (index: number) => (index === position ? null : index > position ? index - 1 : index);
  return renumbered(module, module.items.filter((_, index) => index !== position), placeOf, []);
}
