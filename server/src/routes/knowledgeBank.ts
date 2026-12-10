import express, { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { GENERAL_BANK, KnowledgeDocument, Organization } from '../models';
import { isMediaUrl } from '../services/mediaStore';
import { kindFromFileName } from '../services/aiAgent/extraction';
import { deleteDocument, ingestDocument } from '../services/aiAgent/knowledgeBank';
import { publicUrl } from '../services/aiAgent/siteReader';
import { canUseBank } from '../services/aiAgent/access';
import { logAdminAction } from './admin';

const router = Router();
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_TEXT_CHARS = 1_000_000;

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));

async function resolveBank(raw: unknown, req: Request): Promise<{ bankKey: string; organizationId: Types.ObjectId | null } | null> {
  const bank = String(raw ?? '');
  if (!(await canUseBank(req, bank))) return null;
  if (bank === GENERAL_BANK) return { bankKey: GENERAL_BANK, organizationId: null };
  if (!Types.ObjectId.isValid(bank)) return null;
  const organization = await Organization.exists({ _id: bank });
  return organization ? { bankKey: bank, organizationId: new Types.ObjectId(bank) } : null;
}

function cleanTitle(raw: unknown, fallback: string): string {
  const title = typeof raw === 'string' ? raw.trim().slice(0, 200) : '';
  return title || fallback.slice(0, 200);
}

async function downloadMedia(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const size = Number(res.headers.get('content-length') ?? 0);
  if (size > MAX_FILE_BYTES) throw new Error('too large');
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_FILE_BYTES) throw new Error('too large');
  return buffer;
}

router.get('/documents', async (req: Request, res: Response) => {
  const bank = await resolveBank(req.query.bank, req);
  if (!bank) {
    res.status(400).json({ error: 'unknown bank' });
    return;
  }
  const documents = await KnowledgeDocument.find({ bankKey: bank.bankKey }).sort({ createdAt: -1 }).lean();
  res.json({ documents });
});

router.post('/documents/file', async (req: Request<{}, {}, { bank?: unknown; fileUrl?: unknown; fileName?: unknown; title?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req);
  const fileUrl = typeof req.body.fileUrl === 'string' ? req.body.fileUrl : '';
  const fileName = typeof req.body.fileName === 'string' ? req.body.fileName : fileUrl.split('/').pop() ?? '';
  const kind = kindFromFileName(fileName);
  if (!bank || !fileUrl || !isMediaUrl(fileUrl)) {
    res.status(400).json({ error: 'bank and an uploaded fileUrl are required' });
    return;
  }
  if (!kind) {
    res.status(400).json({ error: 'unsupported_file' });
    return;
  }
  const doc = await KnowledgeDocument.create({
    ...bank,
    title: cleanTitle(req.body.title, fileName.replace(/\.[^.]+$/, '')),
    kind,
    fileName,
    fileUrl,
    uploadedByEmail: createdByEmailForNewResource(req),
  });
  logAdminAction(req, 'add_knowledge_document', 'knowledge_document', String(doc._id), doc.title, { bank: bank.bankKey, kind });
  res.status(201).json({ document: doc });
  downloadMedia(fileUrl)
    .then((buffer) => ingestDocument(String(doc._id), { buffer }))
    .catch(async () => {
      await KnowledgeDocument.updateOne({ _id: doc._id }, { $set: { status: 'failed', error: 'unreadable' } });
    });
});

router.post('/documents/link', async (req: Request<{}, {}, { bank?: unknown; url?: unknown; title?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req);
  const url = publicUrl(req.body.url);
  if (!bank || !url) {
    res.status(400).json({ error: 'bank and a public https url are required' });
    return;
  }
  const doc = await KnowledgeDocument.create({
    ...bank,
    title: cleanTitle(req.body.title, url.href),
    kind: 'url',
    sourceUrl: url.href,
    uploadedByEmail: createdByEmailForNewResource(req),
  });
  logAdminAction(req, 'add_knowledge_document', 'knowledge_document', String(doc._id), doc.title, { bank: bank.bankKey, kind: 'url' });
  res.status(201).json({ document: doc });
  void ingestDocument(String(doc._id), { url: url.href });
});

router.post('/documents/text', express.json({ limit: '3mb' }), async (req: Request<{}, {}, { bank?: unknown; title?: unknown; text?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req);
  const text = typeof req.body.text === 'string' ? req.body.text.slice(0, MAX_TEXT_CHARS) : '';
  if (!bank || text.trim().length < 40) {
    res.status(400).json({ error: 'bank and at least 40 characters of text are required' });
    return;
  }
  const doc = await KnowledgeDocument.create({
    ...bank,
    title: cleanTitle(req.body.title, text.trim().split('\n')[0]),
    kind: 'text',
    uploadedByEmail: createdByEmailForNewResource(req),
  });
  logAdminAction(req, 'add_knowledge_document', 'knowledge_document', String(doc._id), doc.title, { bank: bank.bankKey, kind: 'text' });
  res.status(201).json({ document: doc });
  void ingestDocument(String(doc._id), { text });
});

router.patch('/documents/:id', async (req: Request<{ id: string }, {}, { title?: unknown; topics?: unknown; tags?: unknown }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const owned = await KnowledgeDocument.findById(req.params.id, { bankKey: 1 }).lean();
  if (!owned || !(await canUseBank(req, owned.bankKey))) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const update: Record<string, unknown> = {};
  if (typeof req.body.title === 'string' && req.body.title.trim()) update.title = req.body.title.trim().slice(0, 200);
  for (const field of ['topics', 'tags'] as const) {
    const value = req.body[field];
    if (Array.isArray(value)) update[field] = [...new Set(value.map((v) => String(v).trim()).filter(Boolean))].slice(0, 30);
  }
  const doc = await KnowledgeDocument.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
  if (!doc) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  res.json({ document: doc });
});

router.delete('/documents/:id', async (req: Request<{ id: string }>, res: Response) => {
  if (!Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const doc = await KnowledgeDocument.findById(req.params.id, { title: 1, bankKey: 1 }).lean();
  if (!doc || !(await canUseBank(req, doc.bankKey))) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  await deleteDocument(req.params.id);
  logAdminAction(req, 'delete_knowledge_document', 'knowledge_document', req.params.id, doc.title);
  res.json({ ok: true });
});

export default router;
