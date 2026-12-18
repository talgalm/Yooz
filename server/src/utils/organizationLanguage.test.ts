import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailLanguageOf, exportLanguageOf, parseEmailLanguage } from './organizationLanguage';

test('a company writes its manager emails in Hebrew unless it chose English', () => {
  assert.equal(emailLanguageOf({ emailLanguage: 'en' }), 'en');
  assert.equal(emailLanguageOf({ emailLanguage: 'fr' }), 'he');
  assert.equal(emailLanguageOf({}), 'he');
  assert.equal(emailLanguageOf(null), 'he');
  assert.equal(parseEmailLanguage('en'), 'en');
  assert.equal(parseEmailLanguage('xx'), null);
});

test('an admin download follows the language of the admin screen, Hebrew when it is not sent', () => {
  assert.equal(exportLanguageOf({ headers: { 'x-yooz-lang': 'en' }, query: {} }), 'en');
  assert.equal(exportLanguageOf({ headers: {}, query: { lang: 'en-US' } }), 'en');
  assert.equal(exportLanguageOf({ headers: {}, query: {} }), 'he');
  assert.equal(exportLanguageOf({ headers: { 'x-yooz-lang': 'fr' }, query: {} }), 'he');
});
