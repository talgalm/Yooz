import { test } from 'node:test';
import assert from 'node:assert/strict';
import { learningBlockers } from './learning';

test('a company activity needs no contact field, because workers log in with their own account', () => {
  assert.deepEqual(learningBlockers({ connectionType: 'single', loginFields: ['name'], organizationId: 'org1' }), []);
  assert.deepEqual(learningBlockers({ connectionType: 'single', loginFields: ['name'], organizationId: null }), ['no_contact_field', 'no_organization']);
  assert.deepEqual(learningBlockers({ connectionType: 'group', loginFields: ['name'], organizationId: 'org1' }), ['group_activity', 'no_contact_field']);
});
