import express, { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { createdByEmailForNewResource } from '../middleware/customerScope';
import { GENERAL_BANK, KnowledgeDocument, Organization } from '../models';
import { isMediaUrl } from '../services/mediaStore';
import { ExtractionError, kindFromFileName } from '../services/aiAgent/extraction';
import { deleteDocument, ingestDocument, MAX_BANK_FILE_BYTES } from '../services/aiAgent/knowledgeBank';
import { planTopicsOfDocument, rebuildWeeksUsing } from '../services/weekly/weeklyRunner';
import { holdTopicAssignment, isAssigningTopics, queueTopicAssignment } from '../services/topicAssignment';
import { publicUrl } from '../services/aiAgent/siteReader';
import { canUseBank } from '../services/aiAgent/access';
import { parentAudience, validAudience, WHOLE_COMPANY } from '../services/audience';
import { logAdminAction } from './admin';

const router = Router();
const MAX_TEXT_CHARS = 1_000_000;

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));

async function resolveBank(raw: unknown, req: Request, rawAudience?: unknown): Promise<{ bankKey: string; organizationId: Types.ObjectId | null; audience: string } | null> {
  const bank = String(raw ?? '');
  if (!(await canUseBank(req, bank))) return null;
  if (bank === GENERAL_BANK) return { bankKey: GENERAL_BANK, organizationId: null, audience: WHOLE_COMPANY };
  if (!Types.ObjectId.isValid(bank)) return null;
  const organization = await Organization.findById(bank, { sites: 1 }).lean();
  const audience = organization ? validAudience(organization, rawAudience) : null;
  return organization && audience !== null ? { bankKey: bank, organizationId: organization._id, audience } : null;
}

function cleanTitle(raw: unknown, fallback: string): string {
  const title = typeof raw === 'string' ? raw.trim().slice(0, 200) : '';
  return title || fallback.slice(0, 200);
}

async function downloadMedia(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const size = Number(res.headers.get('content-length') ?? 0);
  if (size > MAX_BANK_FILE_BYTES) {
    await res.body?.cancel();
    throw new ExtractionError('too_large', `${size} bytes`);
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BANK_FILE_BYTES) throw new ExtractionError('too_large', `${buffer.length} bytes`);
  return buffer;
}

router.get('/documents', async (req: Request, res: Response) => {
  const bank = await resolveBank(req.query.bank, req);
  if (!bank) {
    res.status(400).json({ error: 'unknown bank' });
    return;
  }
  const documents = await KnowledgeDocument.find({ bankKey: bank.bankKey }).sort({ createdAt: -1 }).lean();
  res.json({ documents, assigning: await isAssigningTopics(bank.bankKey) });
});

router.post('/documents/file', async (req: Request<{}, {}, { bank?: unknown; audience?: unknown; fileUrl?: unknown; fileName?: unknown; title?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req, req.body.audience);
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
  const placed = holdTopicAssignment(bank.bankKey);
  downloadMedia(fileUrl)
    .then((buffer) => ingestDocument(String(doc._id), { buffer }))
    .then(() => planTopicsOfDocument(String(doc._id), bank.bankKey))
    .catch(async (err: unknown) => {
      await KnowledgeDocument.updateOne({ _id: doc._id }, { $set: { status: 'failed', error: err instanceof ExtractionError ? err.reason : 'unreadable' } });
    })
    .finally(placed);
});

router.post('/documents/link', async (req: Request<{}, {}, { bank?: unknown; audience?: unknown; url?: unknown; title?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req, req.body.audience);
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
  const placed = holdTopicAssignment(bank.bankKey);
  void ingestDocument(String(doc._id), { url: url.href }).then(() => planTopicsOfDocument(String(doc._id), bank.bankKey)).finally(placed);
});

router.post('/documents/text', express.json({ limit: '3mb' }), async (req: Request<{}, {}, { bank?: unknown; audience?: unknown; title?: unknown; text?: unknown }>, res: Response) => {
  const bank = await resolveBank(req.body.bank, req, req.body.audience);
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
  const placed = holdTopicAssignment(bank.bankKey);
  void ingestDocument(String(doc._id), { text }).then(() => planTopicsOfDocument(String(doc._id), bank.bankKey)).finally(placed);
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
  const doc = await KnowledgeDocument.findById(req.params.id, { title: 1, bankKey: 1, audience: 1 }).lean();
  if (!doc || !(await canUseBank(req, doc.bankKey))) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  const from = req.query.audience === undefined ? null : await resolveBank(doc.bankKey, req, req.query.audience);
  if (req.query.audience !== undefined && !from) {
    res.status(400).json({ error: 'invalid audience' });
    return;
  }
  const organization = from?.organizationId ? await Organization.findById(from.organizationId, { sites: 1 }).lean() : null;
  if (from && organization && from.audience !== doc.audience && parentAudience(organization, from.audience) === doc.audience) {
    await KnowledgeDocument.updateOne({ _id: doc._id }, { $addToSet: { hiddenIn: from.audience } });
    logAdminAction(req, 'hide_knowledge_document', 'knowledge_document', req.params.id, doc.title);
    res.json({ ok: true });
    return;
  }
  await deleteDocument(req.params.id);
  void rebuildWeeksUsing(req.params.id, doc.bankKey);
  if (Types.ObjectId.isValid(doc.bankKey)) void queueTopicAssignment(doc.bankKey);
  logAdminAction(req, 'delete_knowledge_document', 'knowledge_document', req.params.id, doc.title);
  res.json({ ok: true });
});

export default router;
