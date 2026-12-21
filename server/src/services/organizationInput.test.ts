import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duplicateUnitName, newWorkerInput, organizationUpdate, parseOrganizationBody, retestDelayTooShort, workerContactChange } from './organizationInput';

test('clearing the contact email, field or colour unsets them instead of leaving the old value', () => {
  const { value } = parseOrganizationBody({ name: 'Acme', contactEmail: '  ', industry: '', color: '', customerEmails: [], webSearchDefault: 'off' });
  assert.ok(value);
  const update = organizationUpdate(value);
  assert.deepEqual(update.$unset, { contactEmail: 1, color: 1, industry: 1 });
  assert.equal('contactEmail' in update.$set, false);
  assert.equal(update.$set.name, 'Acme');
});

test('a filled contact email and field are set and nothing is unset', () => {
  const { value } = parseOrganizationBody({ name: 'Acme', contactEmail: 'Boss@Acme.co.il', industry: 'Building', color: '#6C5CE7' });
  assert.ok(value);
  const update = organizationUpdate(value);
  assert.equal(update.$unset, undefined);
  assert.equal(update.$set.contactEmail, 'boss@acme.co.il');
  assert.equal(update.$set.color, '#6c5ce7');
});

test('the email language is saved with the rest, Hebrew when the form leaves it out, and an unknown one is refused', () => {
  const english = parseOrganizationBody({ name: 'Acme', emailLanguage: 'en' });
  assert.ok(english.value);
  assert.equal(organizationUpdate(english.value).$set.emailLanguage, 'en');
  const unsent = parseOrganizationBody({ name: 'Acme' });
  assert.ok(unsent.value);
  assert.equal(organizationUpdate(unsent.value).$set.emailLanguage, 'he');
  assert.deepEqual(parseOrganizationBody({ name: 'Acme', emailLanguage: 'fr' }), { error: 'emailLanguage must be he or en' });
});

test('two sites, or two departments of one site, may not share a name', () => {
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [] }, { name: ' haifa ', departments: [] }]), 'haifa');
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [{ name: 'Electric' }, { name: 'ELECTRIC' }] }]), 'ELECTRIC');
  assert.equal(duplicateUnitName([{ name: 'Haifa', departments: [{ name: 'Electric' }] }, { name: 'Eilat', departments: [{ name: 'Electric' }] }]), null);
});

test('a retest a few minutes after the lesson is refused, zero and whole days are fine', () => {
  assert.equal(retestDelayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 2 / 60 }), true);
  assert.equal(retestDelayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 5 / 60 }), false);
  assert.equal(retestDelayTooShort({ daysUntilRetest: 0, hoursUntilRetest: 0 }), false);
  assert.equal(retestDelayTooShort({ daysUntilRetest: 2, hoursUntilRetest: 0 }), false);
});

test('changing the email a worker logs in with changes their login too', () => {
  const change = workerContactChange({ name: 'Dana', email: 'dana@old.co.il', phone: '0501234567', username: 'dana@old.co.il' }, { email: 'Dana@New.co.il' });
  assert.ok(!('error' in change));
  assert.equal(change.next.username, 'dana@new.co.il');
  assert.deepEqual(change.update.$set, { name: 'Dana', email: 'dana@new.co.il', phone: '0501234567', username: 'dana@new.co.il' });
  assert.equal(change.update.$unset, undefined);
});

test('a phone is normalised and an empty field removes it', () => {
  const change = workerContactChange({ name: 'Avi', email: 'avi@a.co.il', phone: '0501111111' }, { phone: '' });
  assert.ok(!('error' in change));
  assert.deepEqual(change.update.$unset, { phone: 1 });
  const typed = workerContactChange({ name: 'Avi', email: 'avi@a.co.il' }, { phone: '052-222-3333' });
  assert.ok(!('error' in typed));
  assert.equal(typed.next.phone, '0522223333');
});

test('a worker keeps at least one contact, and the one they log in with', () => {
  assert.deepEqual(workerContactChange({ name: 'Avi', phone: '0501111111' }, { phone: '' }), { error: 'contact_required' });
  assert.deepEqual(workerContactChange({ name: 'Avi', email: 'a@a.co.il', phone: '0501111111', username: '0501111111' }, { phone: '' }), { error: 'login_contact_required' });
  assert.deepEqual(workerContactChange({ name: 'Avi', phone: '0501111111' }, { email: 'not-an-email' }), { error: 'invalid_email' });
  assert.deepEqual(workerContactChange({ name: 'Avi', phone: '0501111111' }, { name: '  ' }), { error: 'invalid_name' });
});

test('a worker added by hand needs a name and a phone or an email', () => {
  assert.deepEqual(newWorkerInput({ name: 'Dana', phone: '050-123-4567' }), { name: 'Dana', email: null, phone: '0501234567' });
  assert.deepEqual(newWorkerInput({ name: ' Avi ', email: 'Avi@Site.co.il', language: 'en' }), { name: 'Avi', email: 'avi@site.co.il', phone: null, language: 'en' });
  assert.deepEqual(newWorkerInput({ name: 'Dana' }), { error: 'contact_required' });
  assert.deepEqual(newWorkerInput({ phone: '0501234567' }), { error: 'invalid_name' });
  assert.deepEqual(newWorkerInput({ name: 'Dana', email: 'not-an-email' }), { error: 'invalid_email' });
  assert.deepEqual(newWorkerInput({ name: 'Dana', phone: '0501234567', language: 'xx' }), { error: 'invalid_language' });
  assert.deepEqual(newWorkerInput({ name: 'Dana', phone: '0501234567', language: '' }), { name: 'Dana', email: null, phone: '0501234567' });
});
