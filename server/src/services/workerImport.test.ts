import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { DEFAULT_SITE_NAME, DEFAULT_SITE_NAMES, importLanguage, parseWorkerRows, placeRows, readWorkerFile } from './workerImport';
import { ZipLimitError } from '../utils/zipArchive';

test('columns are found by their Hebrew or English titles, in any order', () => {
  const rows = parseWorkerRows([
    ['', ''],
    ['מחלקה', 'טלפון', 'שם מלא', 'סניף'],
    ['גבס', '052-123-4567', 'דנה כהן', 'חיפה'],
    ['', '', '', ''],
    ['חשמל', '+972 54 765 4321', 'יוסי לוי', ''],
  ]);
  assert.deepEqual(rows, [
    { row: 3, name: 'דנה כהן', phone: '0521234567', site: 'חיפה', department: 'גבס' },
    { row: 5, name: 'יוסי לוי', phone: '0547654321', site: '', department: 'חשמל' },
  ]);
});

test('a file without titles is read as name, phone, department', () => {
  const rows = parseWorkerRows([['Dana', '0521234567', 'HR']]);
  assert.deepEqual(rows, [{ row: 1, name: 'Dana', phone: '0521234567', site: '', department: 'HR' }]);
});

test('bad rows are marked and not guessed', () => {
  const rows = parseWorkerRows([
    ['name', 'phone', 'email'],
    ['', '0521234567', ''],
    ['A', '123', ''],
    ['B', '', 'not-an-email'],
    ['C', '', ''],
    ['D', '0521111111', ''],
    ['E', '052-111-1111', ''],
  ]);
  assert.deepEqual(rows.map((r) => r.problem), ['no_name', 'bad_phone', 'bad_email', 'no_contact', undefined, 'duplicate']);
});

test('departments are created inside the right site, and existing ones are reused by name', () => {
  const haifa = { _id: new Types.ObjectId(), name: 'חיפה', departments: [{ _id: new Types.ObjectId(), name: 'גבס' }] };
  const rows = parseWorkerRows([
    ['שם', 'טלפון', 'אתר', 'מחלקה'],
    ['א', '0521000001', 'חיפה', ' גבס '],
    ['ב', '0521000002', 'חיפה', 'חשמל'],
    ['ג', '0521000003', 'אילת', 'גבס'],
    ['ד', '0521000004', '', ''],
  ]);
  const placed = placeRows([haifa], rows);
  assert.deepEqual(placed.createdSites, ['אילת']);
  assert.deepEqual(placed.createdDepartments, ['חיפה - חשמל', 'אילת - גבס']);
  assert.equal(String(placed.placements[0]?.departmentId), String(haifa.departments[0]._id));
  assert.equal(String(placed.placements[1]?.siteId), String(haifa._id));
  assert.equal(placed.placements[3], null);
  assert.equal(haifa.departments.length, 1);
});

test('inside a department every row joins it, whatever the file says, and nothing is opened', () => {
  const gypsum = { _id: new Types.ObjectId(), name: 'גבס' };
  const haifa = { _id: new Types.ObjectId(), name: 'חיפה', departments: [gypsum] };
  const rows = parseWorkerRows([
    ['דנה', '0521000001'],
    ['רון', 'ron@example.com'],
    ['טל', '0521000003', 'חשמל'],
    ['', '0521000004'],
  ]);
  assert.equal(rows[1]?.email, 'ron@example.com');
  assert.equal(rows[1]?.problem, undefined);
  const placed = placeRows([haifa], rows, String(haifa._id), String(gypsum._id));
  assert.deepEqual(placed.createdSites, []);
  assert.deepEqual(placed.createdDepartments, []);
  for (const index of [0, 1, 2]) assert.equal(String(placed.placements[index]?.departmentId), String(gypsum._id));
  assert.equal(String(placed.placements[2]?.siteId), String(haifa._id));
  assert.equal(placed.placements[3], null);
  assert.equal(haifa.departments.length, 1);
});

test('rows without a site go to the chosen site, or to a new main site when there is none', () => {
  const rows = parseWorkerRows([['Dana', '0521234567', 'HR']]);
  const empty = placeRows([], rows);
  assert.deepEqual(empty.createdSites, [DEFAULT_SITE_NAME]);
  assert.deepEqual(empty.createdDepartments, [`${DEFAULT_SITE_NAME} - HR`]);
  const a = { _id: new Types.ObjectId(), name: 'A', departments: [] };
  const b = { _id: new Types.ObjectId(), name: 'B', departments: [] };
  const chosen = placeRows([a, b], rows, String(b._id));
  assert.equal(String(chosen.placements[0]?.siteId), String(b._id));
  assert.deepEqual(chosen.createdSites, []);
});

test('a real Excel file is read from its first sheet, and a phone saved as a number gets its zero back', () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['שם', 'נייד', 'מחלקה'], ['דנה', 521234567, 'גבס']]), 'עובדים');
  const rows = readWorkerFile(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  assert.deepEqual(rows, [{ row: 2, name: 'דנה', phone: '0521234567', site: '', department: 'גבס' }]);
});

test('an English Excel file is read by its English titles, and its new main site gets an English name', () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Name', 'Phone', 'Email', 'Site', 'Department'],
    ['Ron Levi', '', 'ron@example.com', '', 'Plaster'],
    ['Dana Cohen', 521234567, 'Dana@Example.com', 'Haifa', 'Electric'],
    ['Tal', '123', '', '', ''],
  ]), 'Workers');
  const rows = readWorkerFile(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  assert.deepEqual(rows, [
    { row: 2, name: 'Ron Levi', email: 'ron@example.com', site: '', department: 'Plaster' },
    { row: 3, name: 'Dana Cohen', phone: '0521234567', email: 'dana@example.com', site: 'Haifa', department: 'Electric' },
    { row: 4, name: 'Tal', site: '', department: '', problem: 'bad_phone' },
  ]);
  assert.equal(importLanguage(rows), 'en');
  const placed = placeRows([], rows, undefined, undefined, importLanguage(rows));
  assert.deepEqual(placed.createdSites, [DEFAULT_SITE_NAMES.en, 'Haifa']);
  assert.deepEqual(placed.createdDepartments, ['Main - Plaster', 'Haifa - Electric']);
});

test('a Hebrew file keeps the Hebrew main site, and a main site in either language is reused', () => {
  const rows = parseWorkerRows([['שם', 'טלפון', 'מחלקה'], ['דנה', '0521234567', 'גבס']]);
  assert.equal(importLanguage(rows), 'he');
  assert.deepEqual(placeRows([], rows, undefined, undefined, importLanguage(rows)).createdSites, [DEFAULT_SITE_NAME]);
  const main = { _id: new Types.ObjectId(), name: 'Main', departments: [] };
  const other = { _id: new Types.ObjectId(), name: 'Eilat', departments: [] };
  const reused = placeRows([main, other], rows, undefined, undefined, 'he');
  assert.deepEqual(reused.createdSites, []);
  assert.equal(String(reused.placements[0]?.siteId), String(main._id));
});

test('a spreadsheet that unpacks past the size limit is refused before the Excel reader opens it', async () => {
  const zip = new JSZip();
  zip.file('xl/worksheets/sheet1.xml', ' '.repeat(65 * 1024 * 1024));
  const bomb = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  assert.ok(bomb.length < 1024 * 1024);
  assert.throws(() => readWorkerFile(bomb), ZipLimitError);
});
