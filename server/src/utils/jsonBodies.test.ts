import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { jsonExcept, ROUTES_WITH_OWN_JSON_LIMIT, tooLargeBody } from './jsonBodies';

async function withApp(run: (base: string) => Promise<void>): Promise<void> {
  const app = express();
  app.use(jsonExcept(ROUTES_WITH_OWN_JSON_LIMIT));
  const bank = express.Router();
  bank.post('/documents/text', express.json({ limit: '3mb' }), (req, res) => {
    res.json({ length: String(req.body.text).length });
  });
  app.use('/api/admin/knowledge', bank);
  app.post('/api/admin/ai-agent/requests/abc/save', express.json({ limit: '2mb' }), (req, res) => {
    res.json({ drafts: Array.isArray(req.body.drafts) ? req.body.drafts.length : 0 });
  });
  app.post('/api/other', (req, res) => {
    res.json({ ok: Boolean(req.body) });
  });
  app.use(tooLargeBody);
  app.use((_err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: 'Internal server error' });
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const post = (url: string, body: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('a 195KB paste and a large draft get their own limit, and anything too large is a 413 with JSON', async () => {
  await withApp(async (base) => {
    const paste = await post(`${base}/api/admin/knowledge/documents/text`, { text: 'א'.repeat(100_000) });
    assert.equal(paste.status, 200);
    assert.deepEqual(await paste.json(), { length: 100_000 });
    const drafts = await post(`${base}/api/admin/ai-agent/requests/abc/save`, { drafts: Array.from({ length: 300 }, () => ({ title: 'x'.repeat(1000) })) });
    assert.equal(drafts.status, 200);
    const huge = await post(`${base}/api/admin/knowledge/documents/text`, { text: 'x'.repeat(4 * 1024 * 1024) });
    assert.equal(huge.status, 413);
    assert.equal(((await huge.json()) as { error?: string }).error, 'too_large');
    const other = await post(`${base}/api/other`, { text: 'x'.repeat(200_000) });
    assert.equal(other.status, 413);
    assert.equal((await post(`${base}/api/other`, { text: 'small' })).status, 200);
  });
});
