import { test } from 'node:test';
import assert from 'node:assert/strict';
import { charsetOf, decodeText, metaCharset } from './textDecoding';

const HEBREW = 'בטיחות בעבודה בגובה';
const legacy = (text: string) => Buffer.from([...text].map((ch) => (ch >= 'א' && ch <= 'ת' ? ch.charCodeAt(0) - 0x5d0 + 0xe0 : ch.charCodeAt(0))));

test('the charset comes from the HTTP header, then from the page meta tag', () => {
  assert.equal(charsetOf('text/html; charset="Windows-1255"'), 'windows-1255');
  assert.equal(charsetOf('text/html'), null);
  assert.equal(metaCharset(Buffer.from('<head><meta http-equiv="Content-Type" content="text/html; charset=windows-1255">')), 'windows-1255');
  assert.equal(metaCharset(Buffer.from('<meta charset="utf-8">')), 'utf-8');
});

test('a page in windows-1255 reads as Hebrew whether the header, the meta tag or nothing says so', () => {
  const page = Buffer.concat([Buffer.from('<html><head><meta charset="windows-1255"></head><body><p>'), legacy(HEBREW), Buffer.from('</p></body></html>')]);
  assert.match(decodeText(page, { html: true }), new RegExp(HEBREW));
  assert.equal(decodeText(legacy(HEBREW), { contentType: 'text/plain; charset=windows-1255' }), HEBREW);
  assert.equal(decodeText(legacy(HEBREW)), HEBREW);
  assert.equal(decodeText(legacy(HEBREW), { contentType: 'text/html; charset=utf-8' }), HEBREW);
});

test('UTF-8 stays UTF-8, a stray bad byte does not turn the page into gibberish, and an unknown label falls back', () => {
  assert.equal(decodeText(Buffer.from(HEBREW)), HEBREW);
  const stray = Buffer.concat([Buffer.from(HEBREW.repeat(10)), Buffer.from([0xff])]);
  assert.ok(decodeText(stray).startsWith(HEBREW));
  assert.equal(decodeText(Buffer.from(HEBREW), { contentType: 'text/html; charset=made-up' }), HEBREW);
  assert.equal(decodeText(Buffer.from('﻿abc', 'utf16le')), 'abc');
});
