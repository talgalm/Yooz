import { test } from 'node:test';
import assert from 'node:assert/strict';
import { organizationUpdate, parseOrganizationBody } from './organizationInput';
import { parseWorkerRows } from './workerImport';
import { companyWorkerLanguage, languageFromCell } from './workerLanguage';

test('a language cell is read by code or name, in Hebrew or English, and anything else is not a language', () => {
  assert.equal(languageFromCell('he'), 'he');
  assert.equal(languageFromCell(' עברית '), 'he');
  assert.equal(languageFromCell('English'), 'en');
  assert.equal(languageFromCell('אנגלית'), 'en');
  assert.equal(languageFromCell('EN'), 'en');
  assert.equal(languageFromCell('רוסית'), null);
  assert.equal(languageFromCell(''), null);
  assert.equal(languageFromCell(undefined), null);
});

test('the worker file takes each worker language from its own column, and leaves it empty when it is missing or unknown', () => {
  const rows = parseWorkerRows([
    ['שם', 'טלפון', 'שפה'],
    ['אבי כהן', '0501234567', 'אנגלית'],
    ['דנה לוי', '0501234568', 'רוסית'],
    ['יוסי', '0501234569', ''],
  ]);
  assert.deepEqual(rows.map((row) => row.language), ['en', undefined, undefined]);
  assert.equal(parseWorkerRows([['name', 'phone', 'language'], ['Avi', '0501234567', 'he']])[0].language, 'he');
  assert.equal(parseWorkerRows([['שם', 'טלפון'], ['אבי', '0501234567']])[0].language, undefined);
});

test('a company without a default worker language speaks Hebrew to its workers', () => {
  assert.equal(companyWorkerLanguage({}), 'he');
  assert.equal(companyWorkerLanguage({ workerLanguage: 'en' }), 'en');
  assert.equal(companyWorkerLanguage(null), 'he');
});

test('the default worker language is saved only when it is sent, and only as a supported language', () => {
  assert.equal(organizationUpdate(parseOrganizationBody({ name: 'Acme', workerLanguage: 'en' }).value!).$set.workerLanguage, 'en');
  assert.equal('workerLanguage' in organizationUpdate(parseOrganizationBody({ name: 'Acme' }).value!).$set, false);
  assert.deepEqual(parseOrganizationBody({ name: 'Acme', workerLanguage: 'fr' }), { error: 'workerLanguage must be he or en' });
});
