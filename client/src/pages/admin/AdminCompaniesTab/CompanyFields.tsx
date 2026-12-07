import { useTranslations } from '../../../context/LanguageContext';
import type { Organization, OrganizationInput, WebSearchLevel } from '../AdminAiAgentTab/aiAgentApi';
import { Field, Hint, Segment, Segments, TextInput } from '../AdminAiAgentTab/styled';
import { texts } from './AdminCompaniesTab.i18n';
import ColorPicker from './ColorPicker';
import { companyColor } from './companyColors';
import { hasBadManagerEmail, managerEmails } from './companyManagers';
import { FieldBlock, FieldTitle, FormGrid } from './styled';

const WEB_LEVELS: WebSearchLevel[] = ['off', 'gaps', 'allowed'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CompanyDraft {
  name: string;
  industry: string;
  contactEmail: string;
  webSearchDefault: WebSearchLevel;
  color: string;
  managers: string;
}

export function draftOf(company: Organization): CompanyDraft {
  return {
    name: company.name,
    industry: company.industry ?? '',
    contactEmail: company.contactEmail ?? '',
    webSearchDefault: company.webSearchDefault,
    color: companyColor(company),
    managers: (company.customerEmails ?? []).join(', '),
  };
}

export function inputOf(draft: CompanyDraft): OrganizationInput {
  return {
    name: draft.name.trim(),
    industry: draft.industry.trim() || undefined,
    contactEmail: draft.contactEmail.trim() || undefined,
    webSearchDefault: draft.webSearchDefault,
    color: draft.color,
    customerEmails: managerEmails(draft.managers),
  };
}

export function draftProblem(draft: CompanyDraft): 'nameTooShort' | 'badEmail' | 'badManagerEmail' | null {
  if (draft.name.trim().length < 2) return 'nameTooShort';
  if (draft.contactEmail.trim() && !EMAIL_RE.test(draft.contactEmail.trim())) return 'badEmail';
  if (hasBadManagerEmail(draft.managers)) return 'badManagerEmail';
  return null;
}

export default function CompanyFields({ draft, onChange, autoFocus }: { draft: CompanyDraft; onChange: (draft: CompanyDraft) => void; autoFocus?: boolean }) {
  const t = useTranslations(texts);
  const set = <K extends keyof CompanyDraft>(key: K, value: CompanyDraft[K]) => onChange({ ...draft, [key]: value });
  const webLabel = (level: WebSearchLevel) => (level === 'off' ? t.webOff : level === 'gaps' ? t.webGaps : t.webAllowed);

  return (
    <>
      <FormGrid>
        <Field>
          {t.name}
          <TextInput value={draft.name} maxLength={100} autoFocus={autoFocus} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field>
          {t.industry}
          <TextInput value={draft.industry} maxLength={60} onChange={(e) => set('industry', e.target.value)} />
        </Field>
        <Field>
          {t.contactEmail}
          <TextInput type="email" dir="ltr" value={draft.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} />
        </Field>
      </FormGrid>
      <FieldBlock>
        <Field>
          {t.managers}
          <TextInput dir="ltr" value={draft.managers} placeholder="manager@company.co.il" onChange={(e) => set('managers', e.target.value)} />
        </Field>
        <Hint>{t.managersHint}</Hint>
      </FieldBlock>
      <FieldBlock>
        <FieldTitle>{t.color}</FieldTitle>
        <ColorPicker value={draft.color} onChange={(color) => set('color', color)} />
        <Hint>{t.colorHint}</Hint>
      </FieldBlock>
      <FieldBlock>
        <FieldTitle>{t.webDefault}</FieldTitle>
        <Segments>
          {WEB_LEVELS.map((level) => (
            <Segment key={level} type="button" $active={draft.webSearchDefault === level} onClick={() => set('webSearchDefault', level)}>{webLabel(level)}</Segment>
          ))}
        </Segments>
        <Hint>{t.webHint}</Hint>
      </FieldBlock>
    </>
  );
}
