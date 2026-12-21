import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateAdmin, requireRole } from '../middleware/adminAuth';
import { Organization } from '../models';
import { canUseBank } from '../services/aiAgent/access';
import { validAudience, WHOLE_COMPANY } from '../services/audience';
import { companyKnowledge, workerKnowledge } from '../services/learning/knowledgeStore';
import { knowledgeWorkbook } from '../services/learning/knowledgeExport';
import { exportLanguageOf } from '../utils/organizationLanguage';

const router = Router();

router.use(authenticateAdmin, requireRole('admin', 'super_admin', 'customer'));

async function ownedOrganization(req: Request, id: string) {
  if (!Types.ObjectId.isValid(id) || !(await canUseBank(req, id))) return null;
  return Organization.findById(id, { name: 1, sites: 1 }).lean();
}

function audienceOf(req: Request, organization: Parameters<typeof validAudience>[0]): string {
  return validAudience(organization, req.query.audience) ?? WHOLE_COMPANY;
}

function daysOf(req: Request): number {
  return Math.min(3650, Math.max(0, Math.round(Number(req.query.days) || 0)));
}

router.get('/:organizationId', async (req: Request<{ organizationId: string }>, res: Response) => {
  const organization = await ownedOrganization(req, req.params.organizationId);
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json(await companyKnowledge(req.params.organizationId, new Date(), daysOf(req), audienceOf(req, organization)));
});

router.get('/:organizationId/export', async (req: Request<{ organizationId: string }>, res: Response) => {
  const organization = await ownedOrganization(req, req.params.organizationId);
  if (!organization) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const days = daysOf(req);
  const buffer = await knowledgeWorkbook(organization.name, days, await companyKnowledge(req.params.organizationId, new Date(), days, audienceOf(req, organization)), exportLanguageOf(req));
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `${organization.name}_knowledge_${dateStr}.xlsx`;
  const asciiName = `${organization.name.replace(/[^\x20-\x7E]/g, '_')}_knowledge_${dateStr}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.send(buffer);
});

router.get('/:organizationId/workers/:workerId', async (req: Request<{ organizationId: string; workerId: string }>, res: Response) => {
  if (!(await ownedOrganization(req, req.params.organizationId))) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const knowledge = await workerKnowledge(req.params.organizationId, req.params.workerId);
  if (!knowledge) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  res.json(knowledge);
});

export default router;
