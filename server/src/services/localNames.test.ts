import test from 'node:test';
import assert from 'node:assert/strict';
import { namesByLanguage, namesIn } from './localNames';

test('Hebrew readers get the names exactly as written', async () => {
  const nameOf = await namesIn('he', ['מגדלי השרון בנייה', 'בטיחות בגובה']);
  assert.equal(nameOf('מגדלי השרון בנייה'), 'מגדלי השרון בנייה');
  assert.equal(nameOf('בטיחות בגובה'), 'בטיחות בגובה');
});

test('a name with no Hebrew in it is never sent for translation', async () => {
  const nameOf = await namesIn('en', ['Northern Stone Ltd', null, undefined, '']);
  assert.equal(nameOf('Northern Stone Ltd'), 'Northern Stone Ltd');
});

test('one lookup per language, however many workers share it', async () => {
  const forLanguage = namesByLanguage(['Acme']);
  assert.equal(forLanguage('he'), forLanguage('he'));
  assert.notEqual(forLanguage('he'), forLanguage('en'));
});
