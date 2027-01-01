import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mainScriptOf, mayRecover, newerScript } from './freshCode';

const page = (name: string) => `<head><script type="module" crossorigin src="/assets/${name}.js"></script><link href="/assets/index-a.css"></head>`;

test('the main script is read from the built page', () => {
  assert.equal(mainScriptOf(page('index-Abc_1-2')), '/assets/index-Abc_1-2.js');
});

test('a development page and an error page have no built script', () => {
  assert.equal(mainScriptOf('<script type="module" src="/src/main.tsx"></script>'), null);
  assert.equal(mainScriptOf('502 Bad Gateway'), null);
});

test('a page that runs an older script asks for the published one', () => {
  assert.equal(newerScript('/assets/index-old.js', '/assets/index-new.js', null), '/assets/index-new.js');
});

test('the same version, or an unknown one, is left alone', () => {
  assert.equal(newerScript('/assets/index-a.js', '/assets/index-a.js', null), null);
  assert.equal(newerScript('/assets/index-a.js', null, null), null);
  assert.equal(newerScript(null, '/assets/index-a.js', null), null);
});

test('a page is reloaded once for a version, never in a loop', () => {
  assert.equal(newerScript('/assets/index-old.js', '/assets/index-new.js', '/assets/index-new.js'), null);
});

test('a missing file reloads the page once a minute at most', () => {
  assert.equal(mayRecover(0, 1_800_000_000_000), true);
  assert.equal(mayRecover(1_800_000_000_000, 1_800_000_030_000), false);
  assert.equal(mayRecover(1_800_000_000_000, 1_800_000_061_000), true);
});
