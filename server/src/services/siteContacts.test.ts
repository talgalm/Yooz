import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { parseStructure } from './audience';
import { contactAddresses } from './learning/processRunner';
import { organizationUpdate, parseOrganizationBody } from './organizationInput';
import { contactsOfSite, MAX_SITE_CONTACTS, parseSiteContacts, siteIdOfAudience } from './siteContacts';
import { bySite } from './weekly/deadline';
import { placeRows } from './workerImport';

const north = new Types.ObjectId();
const south = new Types.ObjectId();
const welding = new Types.ObjectId();
const company = {
  contactEmail: 'office@company.co.il',
  sites: [
    { _id: north, name: 'צפון', departments: [{ _id: welding, name: 'ריתוך' }], contacts: [{ name: 'דנה', email: 'dana@company.co.il' }, { name: '', email: 'safety@company.co.il' }] },
    { _id: south, name: 'דרום', departments: [], contacts: [] },
  ],
};

test('site contacts are a short list of real emails, lower case and without repeats', () => {
  assert.deepEqual(parseSiteContacts([{ name: ' דנה ', email: ' Dana@Company.co.il ' }, { email: 'dana@company.co.il' }]), [{ name: 'דנה', email: 'dana@company.co.il' }]);
  assert.deepEqual(parseSiteContacts([]), []);
  assert.equal(parseSiteContacts([{ name: 'דנה', email: 'not an email' }]), null);
  assert.equal(parseSiteContacts('dana@company.co.il'), null);
  assert.equal(parseSiteContacts(Array.from({ length: MAX_SITE_CONTACTS + 1 }, (_, i) => ({ email: `p${i}@company.co.il` }))), null);
});

test('a site sends to its own contacts, and a site without any falls back to the company contact', () => {
  assert.deepEqual(contactsOfSite(company, north), ['dana@company.co.il', 'safety@company.co.il']);
  assert.deepEqual(contactsOfSite(company, south), ['office@company.co.il']);
  assert.deepEqual(contactsOfSite(company, null), ['office@company.co.il']);
  assert.deepEqual(contactsOfSite({ sites: company.sites }, south), []);
});

test('a department schedule belongs to the site it sits in', () => {
  assert.equal(siteIdOfAudience(company, `dept:${welding}`), String(north));
  assert.equal(siteIdOfAudience(company, `site:${south}`), String(south));
  assert.equal(siteIdOfAudience(company, ''), null);
});

test('a learning notice goes to a contact chosen for the test, then the worker site, then the activity manager, then the company', () => {
  const proc = (contactEmail: string) => ({ settings: { contactEmail } }) as never;
  assert.deepEqual(contactAddresses(proc('chosen@company.co.il'), {}, company, north), ['chosen@company.co.il']);
  assert.deepEqual(contactAddresses(proc('office@company.co.il'), {}, company, north), ['dana@company.co.il', 'safety@company.co.il']);
  assert.deepEqual(contactAddresses(proc(''), { managerEmail: ' Boss@Company.co.il ' }, company, south), ['boss@company.co.il']);
  assert.deepEqual(contactAddresses(proc(''), {}, company, south), ['office@company.co.il']);
  assert.deepEqual(contactAddresses(proc(''), {}, { sites: [] }, null), []);
});

test('the missed report is split by site, workers without a site together', () => {
  const groups = bySite([{ _id: 1, siteId: north }, { _id: 2, siteId: south }, { _id: 3, siteId: north }, { _id: 4 }]);
  assert.deepEqual([...groups.keys()], [String(north), String(south), '']);
  assert.deepEqual(groups.get(String(north))?.map((w) => w._id), [1, 3]);
});

test('saving the structure or importing workers keeps every site contact', () => {
  const parsed = parseStructure(company, [{ _id: String(north), name: 'צפון', departments: [{ _id: String(welding), name: 'ריתוך' }] }, { name: 'מרכז', departments: [] }]);
  assert.deepEqual(parsed?.sites[0].contacts, company.sites[0].contacts);
  assert.deepEqual(parsed?.sites[1].contacts, []);
  const placed = placeRows(company.sites, [{ row: 2, name: 'אבי', phone: '0501234567', site: 'מרכז', department: '' }]);
  assert.deepEqual(placed.sites[0].contacts, company.sites[0].contacts);
  assert.deepEqual(placed.sites[2].contacts, []);
});

test('saving the company details leaves the old company contact alone unless it is sent', () => {
  const unsent = parseOrganizationBody({ name: 'Acme' }).value!;
  assert.equal('contactEmail' in organizationUpdate(unsent).$set, false);
  assert.equal(organizationUpdate(unsent).$unset?.contactEmail, undefined);
  const cleared = parseOrganizationBody({ name: 'Acme', contactEmail: '' }).value!;
  assert.equal(organizationUpdate(cleared).$unset?.contactEmail, 1);
});
