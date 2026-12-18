import { useState } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Button, Card, CardTitle, ErrorBox, Hint, IconButton, Row, TextInput } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { errorBodyOf, errorCodeOf, saveStructure, siteDrafts, type SiteDraft } from './companyApi';
import { texts } from './CompanyStructure.i18n';
import { DepartmentPill, DepartmentRow, PillRemove, SiteBlock, SiteHead, SiteList, UnitIcon } from './CompanyStructure.styled';
import { duplicateUnitName } from './structureNames';

export default function CompanyStructure({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const [sites, setSites] = useState<SiteDraft[]>(() => siteDrafts(company));
  const companySites = JSON.stringify(siteDrafts(company));
  const [base, setBase] = useState(companySites);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (base !== companySites) {
    setBase(companySites);
    if (JSON.stringify(sites) === base) setSites(siteDrafts(company));
  }
  const dirty = JSON.stringify(sites) !== companySites;

  const errorText = (err: unknown): string => {
    const code = errorCodeOf(err);
    const body = errorBodyOf(err);
    if (code === 'duplicate_name') return t.duplicate(String(body.name ?? ''));
    if (code === 'structure_building') return t.building;
    if (code === 'structure_in_use') return t.inUse(Array.isArray(body.units) ? body.units.map(String).join(', ') : '');
    return t.failed;
  };

  const update = (next: SiteDraft[]) => {
    setSites(next);
    setSaved(false);
    setError(null);
  };
  const editSite = (index: number, change: Partial<SiteDraft>) => update(sites.map((site, i) => (i === index ? { ...site, ...change } : site)));
  const addSite = () => {
    update([...sites, { name: '', departments: [] }]);
    setFocusKey(`site-${sites.length}`);
  };
  const addDepartment = (index: number) => {
    editSite(index, { departments: [...sites[index].departments, { name: '' }] });
    setFocusKey(`dept-${index}-${sites[index].departments.length}`);
  };

  const save = async () => {
    if (sites.some((site) => !site.name.trim() || site.departments.some((d) => !d.name.trim()))) {
      setError(t.missingName);
      return;
    }
    const duplicate = duplicateUnitName(sites);
    if (duplicate) {
      setError(t.duplicate(duplicate));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await saveStructure(company._id, { sites });
      await onChanged();
      setSites(siteDrafts(result));
      setSaved(true);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };

  return (
    <Card style={{ padding: 24, gap: 18 }}>
      <div>
        <CardTitle>{t.title}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4, maxWidth: 720 }}>{t.hint}</Hint>
      </div>

      {sites.length === 0 && <Hint style={{ fontSize: 14 }}>{t.noUnits}</Hint>}
      {sites.length > 0 && (
        <SiteList>
          {sites.map((site, index) => (
            <SiteBlock key={site._id ?? `new-${index}`}>
              <SiteHead>
                <UnitIcon><CompanyIcon name="building" size={17} /></UnitIcon>
                <TextInput
                  value={site.name}
                  placeholder={t.unitName}
                  aria-label={t.unitName}
                  autoFocus={focusKey === `site-${index}`}
                  onChange={(e) => editSite(index, { name: e.target.value })}
                />
                <IconButton type="button" aria-label={t.removeUnit} title={t.removeUnit} onClick={() => update(sites.filter((_, i) => i !== index))}>
                  <CompanyIcon name="trash" size={16} />
                </IconButton>
              </SiteHead>
              <DepartmentRow>
                {site.departments.map((department, deptIndex) => (
                  <DepartmentPill key={department._id ?? `new-${deptIndex}`} style={{ ['--chars' as string]: `${Math.max(4, department.name.length + 2)}ch` }}>
                    <input
                      value={department.name}
                      placeholder={t.departmentName}
                      aria-label={t.departmentName}
                      autoFocus={focusKey === `dept-${index}-${deptIndex}`}
                      onChange={(e) => editSite(index, { departments: site.departments.map((d, i) => (i === deptIndex ? { ...d, name: e.target.value } : d)) })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDepartment(index); } }}
                    />
                    <PillRemove type="button" aria-label={t.removeDepartment(department.name)} onClick={() => editSite(index, { departments: site.departments.filter((_, i) => i !== deptIndex) })}>
                      <CompanyIcon name="x" size={13} stroke={2.2} />
                    </PillRemove>
                  </DepartmentPill>
                ))}
                <Button type="button" $variant="quiet" $small onClick={() => addDepartment(index)}>
                  <CompanyIcon name="plus" size={14} stroke={2.2} />
                  {t.addDepartment}
                </Button>
              </DepartmentRow>
            </SiteBlock>
          ))}
        </SiteList>
      )}

      {error && <ErrorBox>{error}</ErrorBox>}
      <Row>
        <Button type="button" onClick={addSite}>
          <CompanyIcon name="plus" size={16} stroke={2.2} />
          {t.addUnit}
        </Button>
        <Button type="button" $variant="primary" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? t.saving : t.save}
        </Button>
        {saved && !dirty && (
          <Hint role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1f6f47', fontWeight: 600 }}>
            <CompanyIcon name="check" size={16} stroke={2.4} />
            {t.saved}
          </Hint>
        )}
      </Row>
    </Card>
  );
}
