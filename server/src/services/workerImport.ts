import crypto from 'node:crypto';
import { Types } from 'mongoose';
import * as XLSX from 'xlsx';
import { Employee, Organization, type IOrganization, type ISite, type ISiteContact } from '../models';
import { loginEmail, loginPhone, type WorkerLanguage } from './workerAccounts';
import { companyWorkerLanguage, languageFromCell } from './workerLanguage';
import { OFFICE_ZIP_LIMITS, readZipTexts } from '../utils/zipArchive';

export const MAX_IMPORT_ROWS = 2000;
export const DEFAULT_SITE_NAMES = { he: 'ראשי', en: 'Main' } as const;
export const DEFAULT_SITE_NAME = DEFAULT_SITE_NAMES.he;
export type ImportLanguage = keyof typeof DEFAULT_SITE_NAMES;
const MAX_NAME = 80;
const HEBREW_LETTER = /[\u05d0-\u05ea]/;

type Column = 'name' | 'phone' | 'email' | 'site' | 'department' | 'language';

const HEADERS: Record<Column, string[]> = {
  name: ['שם', 'שם מלא', 'שם העובד', 'עובד', 'name', 'full name', 'employee', 'employee name', 'worker', 'worker name'],
  phone: ['טלפון', 'נייד', 'מספר טלפון', 'מספר', 'פלאפון', 'phone', 'mobile', 'phone number', 'mobile phone', 'cell', 'cell phone', 'telephone'],
  email: ['אימייל', 'מייל', 'דוא"ל', 'דואל', 'email', 'e-mail', 'mail', 'email address', 'e-mail address'],
  site: ['קבוצה', 'אתר', 'משרד', 'סניף', 'מפעל', 'group', 'site', 'office', 'branch', 'location', 'factory', 'plant'],
  department: ['מחלקה', 'צוות', 'תחום', 'department', 'team', 'dept'],
  language: ['שפה', 'שפת העובד', 'language', 'lang'],
};

export type ImportProblem = 'no_name' | 'no_contact' | 'bad_phone' | 'bad_email' | 'duplicate';

export interface ImportRow {
  row: number;
  name: string;
  phone?: string;
  email?: string;
  site: string;
  department: string;
  language?: WorkerLanguage;
  problem?: ImportProblem;
}

const cell = (value: unknown): string => String(value ?? '').trim();
const withLeadingZero = (raw: string): string => (/^[1-9]\d{7,8}$/.test(raw) ? `0${raw}` : raw);
const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

function headerColumns(header: string[]): Partial<Record<Column, number>> | null {
  const found: Partial<Record<Column, number>> = {};
  header.forEach((title, index) => {
    for (const column of Object.keys(HEADERS) as Column[]) {
      const names = HEADERS[column];
      if (found[column] === undefined && names.some((name) => sameName(name, title))) found[column] = index;
    }
  });
  return found.name !== undefined ? found : null;
}

export function parseWorkerRows(table: unknown[][]): ImportRow[] {
  const rows = table.map((row) => (Array.isArray(row) ? row.map(cell) : []));
  const headerAt = rows.findIndex((row) => row.some(Boolean));
  if (headerAt < 0) return [];
  const named = headerColumns(rows[headerAt]);
  const columns = named ?? { name: 0, phone: 1, department: 2 };
  const firstRow = named ? headerAt + 1 : headerAt;
  const seen = new Set<string>();
  const parsed: ImportRow[] = [];
  for (let index = firstRow; index < rows.length && parsed.length < MAX_IMPORT_ROWS; index++) {
    const row = rows[index];
    if (!row.some(Boolean)) continue;
    const pick = (column: Column) => (columns[column] === undefined ? '' : row[columns[column]!] ?? '');
    const second = pick('phone');
    const emailInPhoneColumn = !named && second.includes('@');
    const rawPhone = emailInPhoneColumn ? '' : second;
    const rawEmail = emailInPhoneColumn ? second : pick('email');
    const phone = loginPhone(withLeadingZero(rawPhone)) ?? undefined;
    const email = loginEmail(rawEmail) ?? undefined;
    const name = pick('name').slice(0, MAX_NAME);
    const keys = [phone && `p:${phone}`, email && `e:${email}`].filter((key): key is string => Boolean(key));
    const problem: ImportProblem | undefined = !name ? 'no_name'
      : rawPhone && !phone ? 'bad_phone'
        : rawEmail && !email ? 'bad_email'
          : !phone && !email ? 'no_contact'
            : keys.some((key) => seen.has(key)) ? 'duplicate'
              : undefined;
    keys.forEach((key) => seen.add(key));
    const language = languageFromCell(pick('language'));
    parsed.push({ row: index + 1, name, ...(phone && { phone }), ...(email && { email }), site: pick('site'), department: pick('department'), ...(language && { language }), ...(problem && { problem }) });
  }
  return parsed;
}

const ZIP_LOCAL_SIGNATURE = 0x04034b50;

function assertUnpacksWithinLimits(buffer: Buffer): void {
  if (buffer.length >= 4 && buffer.readUInt32LE(0) === ZIP_LOCAL_SIGNATURE) readZipTexts(buffer, () => true, OFFICE_ZIP_LIMITS);
}

export function readWorkerFile(buffer: Buffer): ImportRow[] {
  assertUnpacksWithinLimits(buffer);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return [];
  return parseWorkerRows(XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as unknown[][]);
}

export function importLanguage(rows: ImportRow[]): ImportLanguage {
  return rows.some((row) => HEBREW_LETTER.test(`${row.name} ${row.site} ${row.department}`)) ? 'he' : 'en';
}

type Structure = (Pick<ISite, '_id' | 'name' | 'departments'> & { contacts?: ISiteContact[] })[];

export function placeRows(sites: Structure, rows: ImportRow[], defaultSiteId?: string, departmentId?: string, language: ImportLanguage = 'he') {
  const next: Structure = sites.map((site) => ({ _id: site._id, name: site.name, departments: site.departments.map((d) => ({ _id: d._id, name: d.name })), contacts: site.contacts ?? [] }));
  const createdSites: string[] = [];
  const createdDepartments: string[] = [];
  const chosenDepartment = departmentId
    ? next.flatMap((site) => site.departments.filter((d) => String(d._id) === departmentId).map((d) => ({ siteId: site._id, departmentId: d._id })))[0]
    : undefined;
  if (chosenDepartment) return { sites: next, placements: rows.map((row) => (row.problem ? null : chosenDepartment)), createdSites, createdDepartments };
  const fallback = () => {
    const chosen = next.find((site) => String(site._id) === defaultSiteId) ?? (next.length === 1 ? next[0] : undefined);
    if (chosen) return chosen;
    const existing = next.find((site) => Object.values(DEFAULT_SITE_NAMES).some((name) => sameName(site.name, name)));
    if (existing) return existing;
    const site: Structure[number] = { _id: new Types.ObjectId(), name: DEFAULT_SITE_NAMES[language], departments: [], contacts: [] };
    next.push(site);
    createdSites.push(site.name);
    return site;
  };
  const placements = rows.map((row) => {
    if (row.problem || (!row.site && !row.department)) return null;
    let site = row.site ? next.find((s) => sameName(s.name, row.site)) : fallback();
    if (!site) {
      site = { _id: new Types.ObjectId(), name: row.site, departments: [], contacts: [] };
      next.push(site);
      createdSites.push(site.name);
    }
    if (!row.department) return { siteId: site._id };
    let department = site.departments.find((d) => sameName(d.name, row.department));
    if (!department) {
      department = { _id: new Types.ObjectId(), name: row.department };
      site.departments.push(department);
      createdDepartments.push(`${site.name} - ${department.name}`);
    }
    return { siteId: site._id, departmentId: department._id };
  });
  return { sites: next, placements, createdSites, createdDepartments };
}

export async function importWorkers(organization: Pick<IOrganization, '_id' | 'sites' | 'workerLanguage'>, buffer: Buffer, options: { commit: boolean; siteId?: string; departmentId?: string }) {
  const rows = readWorkerFile(buffer);
  const { sites, placements, createdSites, createdDepartments } = placeRows(organization.sites ?? [], rows, options.siteId, options.departmentId, importLanguage(rows));
  const phones = rows.flatMap((row) => (row.phone ? [row.phone] : []));
  const emails = rows.flatMap((row) => (row.email ? [row.email] : []));
  const existing = await Employee.find({ organizationId: organization._id, $or: [{ phone: { $in: phones } }, { email: { $in: emails } }] }, { phone: 1, email: 1 }).lean();
  const matchOf = (row: ImportRow) => existing.find((e) => (row.phone && e.phone === row.phone) || (row.email && e.email === row.email));
  const fallbackLanguage = companyWorkerLanguage(organization);
  const preview = rows.map((row) => ({ ...row, language: row.language ?? (matchOf(row) ? undefined : fallbackLanguage), status: row.problem ? 'problem' : matchOf(row) ? 'update' : 'new' }));
  const counts = { new: preview.filter((r) => r.status === 'new').length, update: preview.filter((r) => r.status === 'update').length, problem: preview.filter((r) => r.status === 'problem').length };
  let failed = 0;
  if (options.commit) {
    if (createdSites.length > 0 || createdDepartments.length > 0) await Organization.updateOne({ _id: organization._id }, { $set: { sites } });
    for (const [index, row] of rows.entries()) {
      if (row.problem) continue;
      const placement = placements[index] ?? {};
      const match = matchOf(row);
      const contact = { ...(row.phone && { phone: row.phone }), ...(row.email && { email: row.email }) };
      try {
        if (match) await Employee.updateOne({ _id: match._id }, { $set: { name: row.name, ...contact, ...placement, ...(row.language && { language: row.language }) } });
        else await Employee.create({ organizationId: organization._id, name: row.name, ...contact, ...placement, language: row.language ?? fallbackLanguage, importedAt: new Date(), accessToken: crypto.randomBytes(24).toString('base64url') });
      } catch (err) {
        console.error('[workers] import row failed', row.row, err instanceof Error ? err.message : err);
        failed += 1;
      }
    }
  }
  return { rows: preview, counts: { ...counts, failed }, createdSites, createdDepartments, committed: options.commit };
}
