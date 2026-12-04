import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrast } from '../../../utils/themeFromActivity';
import { COMPANY_COLORS, COVER_SUBTEXT_ALPHA, companyColor, initialOf, nextCompanyColor } from './companyColors';

function blendWhite(hex: string, alpha: number): string {
  const channel = (start: number) => Math.round(255 * alpha + parseInt(hex.slice(start, start + 2), 16) * (1 - alpha));
  return `#${[1, 3, 5].map((start) => channel(start).toString(16).padStart(2, '0')).join('')}`;
}

test('every cover colour keeps the white title and the softer subtitle readable', () => {
  for (const color of COMPANY_COLORS) {
    assert.ok(contrast('#ffffff', color) >= 6, `${color} title`);
    assert.ok(contrast(blendWhite(color, COVER_SUBTEXT_ALPHA), color) >= 4.5, `${color} subtitle`);
  }
});

test('a saved colour wins, and a company without one always gets the same palette colour', () => {
  assert.equal(companyColor({ _id: 'a1', color: '#123456' }), '#123456');
  const first = companyColor({ _id: '6b0c551af04e6b9539254c30' });
  assert.ok((COMPANY_COLORS as readonly string[]).includes(first));
  assert.equal(companyColor({ _id: '6b0c551af04e6b9539254c30' }), first);
});

test('a new company gets a colour nobody uses yet, then wraps around', () => {
  const taken = COMPANY_COLORS.slice(0, 3).map((color, i) => ({ _id: String(i), color }));
  assert.equal(nextCompanyColor(taken), COMPANY_COLORS[3]);
  const full = COMPANY_COLORS.map((color, i) => ({ _id: String(i), color }));
  const wrapped = nextCompanyColor(full);
  assert.ok((COMPANY_COLORS as readonly string[]).includes(wrapped));
});

test('the grey is a choice, never handed out on its own', () => {
  const graphite = COMPANY_COLORS[COMPANY_COLORS.length - 1];
  for (let i = 0; i < 200; i++) assert.notEqual(companyColor({ _id: `company-${i}` }), graphite);
  const taken = COMPANY_COLORS.slice(0, -1).map((color, i) => ({ _id: String(i), color }));
  assert.notEqual(nextCompanyColor(taken), graphite);
});

test('the initial is the first visible letter, Hebrew included', () => {
  assert.equal(initialOf('  חברת בנייה'), 'ח');
  assert.equal(initialOf('Acme'), 'A');
  assert.equal(initialOf(''), '?');
});
