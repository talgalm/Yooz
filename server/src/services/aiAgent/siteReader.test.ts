import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlTitle, htmlToText, isHeadingsAndLinks, isPublicAddress, publicUrl, readPage, readPublicSite } from './siteReader';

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

const LONG = 'מבצע לא יעסיק עובד בעבודה בגובה אלא בהתקיים התנאים האלה. '.repeat(6);

test('menus, search and print-only lines around the main text are left out', () => {
  const html = `<body><a class="mw-jump-link" href="#x">לדלג לתוכן</a><header><h1>אתר</h1><div role="search">חיפוש</div></header>
    <main><header><h1>תקנות</h1><button>הוספת שפות</button></header><div class="noprint">מתוך ויקיטקסט</div>
    <div><nav><div>דף</div><nav>שיחה</nav></nav><p>${LONG}</p></div><div class="printfooter">אוחזר מתוך</div></main><footer>זכויות</footer></body>`;
  const text = htmlToText(html, 10000);
  assert.match(text, /^תקנות\nמבצע/);
  for (const noise of ['לדלג', 'חיפוש', 'שפות', 'ויקיטקסט', 'דף', 'שיחה', 'אוחזר', 'זכויות']) assert.doesNotMatch(text, new RegExp(noise));
});

test('a page wrapped in one form, and answers that are folded away, keep their text', () => {
  const html = `<body><form id="aspnetForm"><nav>תפריט</nav><div aria-hidden="true">${LONG}</div></form></body>`;
  assert.equal(htmlToText(html, 10000), LONG.trim());
});

test('an unclosed menu or a nearly empty main part does not swallow the page', () => {
  assert.equal(htmlToText('<nav>תפריט<p>נוהל עבודה</p>', 1000), 'תפריט נוהל עבודה');
  assert.match(htmlToText(`<main><p>טוען</p></main><div>${LONG}</div>`, 10000), /מבצע לא יעסיק/);
  assert.equal(htmlToText('<!-- <nav> --><p>נוהל</p>', 1000), 'נוהל');
});

test('thousands of unclosed menus are read quickly', () => {
  const started = Date.now();
  assert.match(htmlToText(`${'<nav>'.repeat(50000)}<p>נוהל</p>`, 1000), /נוהל/);
  assert.ok(Date.now() - started < 5000);
});

test('an index page of headings and links has no content to read, an article or a short page does', () => {
  const links = Array.from({ length: 40 }, (_, i) => `<li><a href="/p${i}">נוהל בטיחות מספר ${i} לעבודה באתר</a></li>`).join('');
  const index = `<main><h1>כל הנהלים</h1><h2>בטיחות</h2><ul>${links}</ul><h2>חירום</h2><ul>${links}</ul></main>`;
  const page = readPage(index, 100_000);
  assert.ok(page.text.length > 1000);
  assert.equal(isHeadingsAndLinks(page), true);
  const intro = 'בעמוד הזה ריכזנו את כל הנהלים של החברה, לפי נושאים, כדי שיהיה קל למצוא אותם בזמן העבודה באתר. ';
  assert.equal(isHeadingsAndLinks(readPage(`<main><h1>כל הנהלים</h1><p>${intro.repeat(2)}</p><ul>${links}</ul></main>`, 100_000)), true);
  const article = `<main><h1>עבודה בגובה</h1><p>${LONG}</p><a href="/x">עוד</a></main>`;
  assert.equal(isHeadingsAndLinks(readPage(article, 100_000)), false);
  assert.equal(readPage(article, 100_000).text, htmlToText(article, 100_000));
  assert.equal(isHeadingsAndLinks(readPage(`<nav><a href="/">בית</a></nav><h1>שעות פתיחה</h1><p>${intro.repeat(3)}</p>`, 100_000)), false);
});

test('thousands of unclosed links are measured quickly', () => {
  const started = Date.now();
  assert.ok(readPage(`${'<a href="/x">קישור '.repeat(50000)}<p>${LONG}</p>`, 1000).bodyLetters >= 0);
  assert.ok(Date.now() - started < 5000);
});
