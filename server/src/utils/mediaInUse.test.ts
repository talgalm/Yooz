import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert';
import mongoose, { Types } from 'mongoose';
import { Organization } from '../models';
import { docMentions, findMediaUsage } from './mediaInUse';

afterEach(() => mock.restoreAll());

const PUBLIC_ID = 'yooz/abc123';
const url = (id: string) => `https://d2gtmltd2d5ols.cloudfront.net/${id}.png`;

test('finds the asset in a free-form game.settings bag', () => {
  assert.ok(docMentions({ name: 'g', settings: { rounds: [{ imageUrl: url(PUBLIC_ID) }] } }, PUBLIC_ID));
});

test('finds a video through its poster', () => {
  assert.ok(docMentions({ module: { popups: [{ poster: `https://d2gtmltd2d5ols.cloudfront.net/${PUBLIC_ID}.jpg` }] } }, PUBLIC_ID));
});

test('an unrelated asset is not a match', () => {
  assert.strictEqual(docMentions({ settings: { imageUrl: url('yooz/zzz999') } }, PUBLIC_ID), false);
});

test('a company logo counts as a use, so the library will not delete it silently', async () => {
  const nothing = { lean: async () => [] };
  const company = { _id: new Types.ObjectId(), name: 'אופק בנייה', logoUrl: url(PUBLIC_ID) };
  mock.method(mongoose.Model, 'find', (() => nothing) as never);
  mock.method(Organization, 'find', (() => ({ lean: async () => [company] })) as never);
  assert.deepStrictEqual(await findMediaUsage(PUBLIC_ID), [{ collection: 'organizations', id: String(company._id), name: 'אופק בנייה' }]);
  assert.deepStrictEqual(await findMediaUsage('yooz/zzz999'), []);
});

test('empty doc / empty needle never claim a match', () => {
  assert.strictEqual(docMentions(null, PUBLIC_ID), false);
  assert.strictEqual(docMentions({ settings: { imageUrl: url(PUBLIC_ID) } }, ''), false);
});
