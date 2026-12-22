import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { audienceName, audiencesOf, audiencesWithin, belongsTo, departmentAudience, documentReaches, documentsOf, parentAudience, parseStructure, placementFor, placementOfUnit, siteAudience, validAudience, workersOf, WHOLE_COMPANY } from './audience';

const siteId = new Types.ObjectId();
const drywall = new Types.ObjectId();
const electric = new Types.ObjectId();
const otherSite = new Types.ObjectId();
const company = {
  sites: [
    { _id: siteId, name: 'אתר חיפה', departments: [{ _id: drywall, name: 'גבס' }, { _id: electric, name: 'חשמל' }] },
    { _id: otherSite, name: 'אתר תל אביב', departments: [] },
  ],
};

test('a worker gets their department, their whole site and the whole company, and the site view counts every worker of the site', () => {
  assert.deepEqual(audiencesOf({}), [WHOLE_COMPANY]);
  assert.deepEqual(audiencesOf({ siteId }), [siteAudience(siteId), WHOLE_COMPANY]);
  assert.deepEqual(audiencesOf({ siteId, departmentId: drywall }), [departmentAudience(drywall), siteAudience(siteId), WHOLE_COMPANY]);
  assert.equal(belongsTo({ siteId, departmentId: drywall }, siteAudience(siteId)), true);
  assert.equal(belongsTo({ siteId: otherSite }, siteAudience(siteId)), false);
  assert.equal(belongsTo({ siteId }, departmentAudience(drywall)), false);
  assert.equal(belongsTo({ siteId, departmentId: drywall }, WHOLE_COMPANY), true);
});

test('only audiences of this company are accepted', () => {
  assert.equal(validAudience(company, undefined), WHOLE_COMPANY);
  assert.equal(validAudience(company, ''), WHOLE_COMPANY);
  assert.equal(validAudience(company, siteAudience(otherSite)), siteAudience(otherSite));
  assert.equal(validAudience(company, departmentAudience(electric)), departmentAudience(electric));
  assert.equal(validAudience(company, departmentAudience(new Types.ObjectId())), null);
  assert.equal(validAudience(company, `site:${drywall}`), null);
  assert.equal(validAudience(company, 42), null);
});

test('a department is only placed inside its own site', () => {
  assert.deepEqual(placementFor(company, null, null), {});
  assert.deepEqual(placementFor(company, String(siteId), null), { siteId });
  assert.deepEqual(placementFor(company, String(siteId), String(electric)), { siteId, departmentId: electric });
  assert.equal(placementFor(company, String(otherSite), String(electric)), null);
  assert.equal(placementFor(company, null, String(electric)), null);
});

test('an invitation link places the worker in its group, or in its department and the group around it', () => {
  assert.deepEqual(placementOfUnit(company, String(otherSite)), { siteId: otherSite });
  assert.deepEqual(placementOfUnit(company, String(electric)), { siteId, departmentId: electric });
  assert.equal(placementOfUnit(company, String(new Types.ObjectId())), null);
  assert.equal(placementOfUnit(company, undefined), null);
  assert.equal(placementOfUnit(company, ['x']), null);
});

test('the workers of an audience and its readable name', () => {
  assert.deepEqual(workersOf(WHOLE_COMPANY), {});
  assert.deepEqual(workersOf(siteAudience(siteId)), { siteId });
  assert.deepEqual(audiencesWithin(company, siteAudience(siteId)), [siteAudience(siteId), departmentAudience(drywall), departmentAudience(electric)]);
  assert.deepEqual(audiencesWithin(company, departmentAudience(drywall)), [departmentAudience(drywall)]);
  assert.deepEqual(workersOf(departmentAudience(drywall)), { departmentId: drywall });
  assert.equal(audienceName(company, departmentAudience(drywall)), 'אתר חיפה - גבס');
  assert.equal(audienceName(company, siteAudience(otherSite)), 'אתר תל אביב');
  assert.equal(audienceName(company, WHOLE_COMPANY), null);
});

test('a saved structure keeps known ids, gives new units new ids and lists what was removed', () => {
  const parsed = parseStructure(company, [
    { _id: String(siteId), name: ' אתר חיפה ', departments: [{ _id: String(drywall), name: 'גבס' }, { name: 'אינסטלציה' }] },
    { _id: 'made-up', name: 'אתר אילת', departments: [] },
  ]);
  assert.ok(parsed);
  assert.equal(String(parsed.sites[0]._id), String(siteId));
  assert.equal(parsed.sites[0].name, 'אתר חיפה');
  assert.equal(String(parsed.sites[0].departments[0]._id), String(drywall));
  assert.notEqual(String(parsed.sites[1]._id), 'made-up');
  assert.deepEqual(parsed.removedSites.map(String), [String(otherSite)]);
  assert.deepEqual(parsed.removedDepartments.map(String), [String(electric)]);
});

test('a structure with an empty name, a repeated id or the wrong shape is refused', () => {
  assert.equal(parseStructure(company, [{ name: '' }]), null);
  assert.equal(parseStructure(company, [{ name: 'a', departments: [{ name: ' ' }] }]), null);
  assert.equal(parseStructure(company, [{ _id: String(siteId), name: 'a' }, { _id: String(siteId), name: 'b' }]), null);
  assert.equal(parseStructure(company, 'sites'), null);
  assert.deepEqual(parseStructure({ sites: [] }, [])?.sites, []);
});

test('a file of the site\'s general unit reaches each of its departments until it is hidden there', () => {
  const general = siteAudience(siteId);
  const drywallUnit = departmentAudience(drywall);
  assert.equal(parentAudience(company, drywallUnit), general);
  assert.equal(parentAudience(company, general), null);
  assert.equal(parentAudience(company, departmentAudience(new Types.ObjectId())), null);
  assert.equal(documentReaches({ audience: general }, drywallUnit, general), true);
  assert.equal(documentReaches({ audience: general, hiddenIn: [drywallUnit] }, drywallUnit, general), false);
  assert.equal(documentReaches({ audience: general, hiddenIn: [drywallUnit] }, departmentAudience(electric), general), true);
  assert.equal(documentReaches({ audience: drywallUnit }, departmentAudience(electric), general), false);
  assert.equal(documentReaches({ audience: siteAudience(otherSite) }, drywallUnit, general), false);
  assert.deepEqual(documentsOf(company, drywallUnit), { $or: [{ audience: drywallUnit }, { audience: general, hiddenIn: { $ne: drywallUnit } }] });
  assert.deepEqual(documentsOf(company, general), { audience: general });
});
