import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { Activity, Game, Organization, Station, User } from '../models';
import { assertModuleOwnedByCustomer, customerCanEditItem, customerCanOpenItem, customerTakesManagerSeat, madeByColleague, newModuleRefs } from './customerScope';

const asRole = (role: string, email = 'boss@a.co.il') => ({ admin: { role, email } }) as unknown as Request;
const customerA = asRole('customer');
const companyA = new Types.ObjectId();
const ownGame = new Types.ObjectId();
const foreignGame = new Types.ObjectId();
const colleagueGame = new Types.ObjectId();
const staffGame = new Types.ObjectId();
const creators = new Map<string, string>([
  [String(ownGame), 'boss@a.co.il'],
  [String(foreignGame), 'boss@b.co.il'],
  [String(colleagueGame), 'hr@a.co.il'],
  [String(staffGame), 'staff@yooz.co.il'],
]);

const lean = <T>(value: T) => ({ lean: async () => value });

function fakeDatabase(options: { usedInCompany?: boolean } = {}) {
  const lookups: string[] = [];
  const byId = (id: unknown) => {
    lookups.push(String(id));
    const createdByEmail = creators.get(String(id));
    return lean(createdByEmail ? { _id: id, createdByEmail } : null);
  };
  mock.method(Game, 'findById', byId as never);
  mock.method(Station, 'findById', byId as never);
  mock.method(Organization, 'find', (() => lean([{ _id: companyA, customerEmails: ['boss@a.co.il', 'hr@a.co.il', 'staff@yooz.co.il'] }])) as never);
  mock.method(User, 'find', ((filter: { email: { $in: string[] } }) =>
    lean(filter.email.$in.filter((email) => email !== 'staff@yooz.co.il').map((email) => ({ email })))) as never);
  mock.method(Activity, 'exists', (async () => (options.usedInCompany ? { _id: new Types.ObjectId() } : null)) as never);
  return lookups;
}

afterEach(() => mock.restoreAll());

test('only refs that are not already in the activity need checking, by type and id', () => {
  const kept = new Types.ObjectId();
  const activity = { module: { items: [{ type: 'game', ref: kept }], missionRef: undefined } };
  const added = newModuleRefs({ items: [{ type: 'game', ref: String(kept) }, { type: 'station', ref: String(kept) }, { type: 'game', ref: 'x' }, { type: 'game', ref: 'x' }, { type: 'game' }] }, activity);
  assert.deepEqual(added, [{ type: 'station', ref: String(kept) }, { type: 'game', ref: 'x' }]);
  assert.deepEqual(newModuleRefs({ type: 'mission', missionRef: 'm1', items: [] }, null), [{ type: 'mission', ref: 'm1' }]);
  assert.deepEqual(newModuleRefs({ items: 'garbage' }, null), []);
  assert.deepEqual(newModuleRefs(null, null), []);
});

test('a colleague is someone the company lists, matched without case', () => {
  assert.equal(madeByColleague({ createdByEmail: 'HR@a.co.il' }, ['hr@a.co.il']), true);
  assert.equal(madeByColleague({ createdByEmail: 'boss@b.co.il' }, ['hr@a.co.il']), false);
  assert.equal(madeByColleague({}, ['hr@a.co.il']), false);
});

test('a customer set as the activity manager still cannot attach another company\'s game', async () => {
  fakeDatabase();
  const activity = { createdByEmail: 'staff@yooz.co.il', managerEmail: 'boss@a.co.il', module: { items: [] } };
  const error = await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'game', ref: String(foreignGame) }] }, activity);
  assert.equal(error, 'Game reference not found or access denied');
});

test('a customer attaches their own and their colleagues\' items, but not one by staff listed on the company', async () => {
  fakeDatabase();
  assert.equal(await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'game', ref: String(ownGame) }, { type: 'game', ref: String(colleagueGame) }] }, null), null);
  assert.equal(await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'game', ref: String(staffGame) }] }, null), 'Game reference not found or access denied');
});

test('items already in the activity stay, unknown or malformed refs are refused', async () => {
  const lookups = fakeDatabase();
  const activity = { module: { items: [{ type: 'game', ref: foreignGame }] } };
  assert.equal(await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'game', ref: String(foreignGame) }] }, activity), null);
  assert.deepEqual(lookups, []);
  assert.equal(await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'game', ref: 'not-an-id' }] }, activity), 'Game reference not found or access denied');
  assert.equal(await assertModuleOwnedByCustomer(customerA, { items: [{ type: 'mystery', ref: String(ownGame) }] }, activity), 'Module reference not found or access denied');
});

test('a customer cannot seat themselves as manager of someone else\'s activity', () => {
  const companyActivity = { createdByEmail: 'staff@yooz.co.il' };
  assert.equal(customerTakesManagerSeat(customerA, companyActivity, ' Boss@A.co.il '), true);
  assert.equal(customerTakesManagerSeat(customerA, companyActivity, 'teacher@a.co.il'), false, 'someone else is fine');
  assert.equal(customerTakesManagerSeat(customerA, companyActivity, ''), false, 'clearing it is fine');
  assert.equal(customerTakesManagerSeat(customerA, { ...companyActivity, managerEmail: 'boss@a.co.il' }, 'boss@a.co.il'), false, 'already assigned by an admin');
  assert.equal(customerTakesManagerSeat(customerA, { createdByEmail: 'boss@a.co.il' }, 'boss@a.co.il'), false, 'their own activity');
  assert.equal(customerTakesManagerSeat(asRole('admin', 'boss@a.co.il'), companyActivity, 'boss@a.co.il'), false);
});

test('admins are not checked at all', async () => {
  const lookups = fakeDatabase();
  assert.equal(await assertModuleOwnedByCustomer(asRole('admin'), { items: [{ type: 'game', ref: String(foreignGame) }] }, null), null);
  assert.equal(await assertModuleOwnedByCustomer(asRole('super_admin'), { items: [{ type: 'game', ref: String(foreignGame) }] }, null), null);
  assert.deepEqual(lookups, []);
  assert.equal(await customerCanEditItem(asRole('admin'), { createdByEmail: 'boss@b.co.il' }), true);
});

test('a game used in the company\'s activity can be opened, but only an owned one can be edited', async () => {
  fakeDatabase({ usedInCompany: true });
  const foreign = { _id: foreignGame, createdByEmail: 'boss@b.co.il' };
  assert.equal(await customerCanOpenItem(customerA, foreign), true);
  assert.equal(await customerCanEditItem(customerA, foreign), false);
  assert.equal(await customerCanEditItem(customerA, { createdByEmail: 'boss@a.co.il' }), true);
  assert.equal(await customerCanEditItem(customerA, { createdByEmail: 'hr@a.co.il' }), true);
  assert.equal(await customerCanEditItem(customerA, { createdByEmail: 'staff@yooz.co.il' }), false);
  assert.equal(await customerCanEditItem(customerA, null), false);
});

test('a game outside the company\'s activities cannot even be opened', async () => {
  fakeDatabase({ usedInCompany: false });
  assert.equal(await customerCanOpenItem(customerA, { _id: foreignGame, createdByEmail: 'boss@b.co.il' }), false);
});
