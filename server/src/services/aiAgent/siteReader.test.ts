import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlTitle, htmlToText, isPublicAddress, publicUrl, readPublicSite } from './siteReader';

test('only public HTTPS addresses can be read', () => {
  for (const url of ['http://example.com', 'https://127.0.0.1', 'https://[::1]', 'https://localhost', 'https://app.local', 'https://user:secret@example.com', 'https://example.com:444', 'file:///etc/hosts']) {
    assert.equal(publicUrl(url), null, url);
  }
  assert.equal(publicUrl('https://example.com/a#fragment')?.href, 'https://example.com/a');
  for (const address of ['127.0.0.1', '10.1.2.3', '172.16.1.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', '::ffff:127.0.0.1', 'fc00::1', '2001:db8::1', '2001:0000::1', '198.18.0.1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});

test('every resolved address and every redirect is checked before a request', async () => {
  let requests = 0;
  await assert.rejects(() => readPublicSite('https://example.com', 1000, {
    resolve: async () => [{ address: '8.8.8.8', family: 4 }, { address: '127.0.0.1', family: 4 }],
    request: async () => { requests += 1; throw new Error('must not request'); },
  }));
  assert.equal(requests, 0);
  await assert.rejects(() => readPublicSite('https://example.com', 1000, {
    resolve: async (hostname) => [{ address: hostname === 'example.com' ? '8.8.8.8' : '169.254.169.254', family: 4 }],
    request: async () => { requests += 1; return { status: 302, location: 'https://metadata.internal.example/latest', contentType: 'text/html', body: Buffer.alloc(0) }; },
  }));
  assert.equal(requests, 1);
});

test('oversized or compressed answers are refused', async () => {
  const resolve = async () => [{ address: '8.8.8.8', family: 4 }];
  await assert.rejects(() => readPublicSite('https://example.com', 10, { resolve, request: async () => ({ status: 200, contentType: 'text/html', body: Buffer.alloc(11) }) }));
  await assert.rejects(() => readPublicSite('https://example.com', 100, { resolve, request: async () => ({ status: 200, contentType: 'text/html', encoding: 'gzip', body: Buffer.alloc(1) }) }));
});

test('page text drops scripts, keeps lines and decodes Hebrew entities', () => {
  const html = '<title>נוהל &amp; בטיחות</title><script>secret()</script><h1>Product &amp; service</h1><p>&#1497;&#x5D5;&#x5D6;</p>';
  assert.equal(htmlTitle(html), 'נוהל & בטיחות');
  assert.equal(htmlToText(html, 1000), 'נוהל & בטיחות Product & service\nיוז');
  assert.equal(htmlToText('<p>abcdef</p>', 3), 'abc');
});
