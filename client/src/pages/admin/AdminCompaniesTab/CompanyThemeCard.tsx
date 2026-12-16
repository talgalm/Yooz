import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from '../../../context/LanguageContext';
import { adminApiFetch } from '../../../utils/adminApi';
import type { Organization } from '../AdminAiAgentTab/aiAgentApi';
import { Card, CardTitle, ErrorBox, Hint, Row } from '../AdminAiAgentTab/styled';
import { texts as wizardTexts } from '../AdminCreateActivityPage/AdminCreateActivityPage.i18n';
import type { CustomTheme } from '../AdminCreateActivityPage/ThemeFormModal';
import ThemePickerModal, { ThemeRow, ThemeRowAction, ThemeRowName, ThemeRowSwatch, ThemeSwatchTiny, builtInThemeOptions, customThemeOption } from '../AdminCreateActivityPage/ThemePickerModal';
import { texts } from './CompanyThemeCard.i18n';
import { SavedNote } from './CompanyPeopleSettings';
import { saveActivityTheme } from './companyApi';

export default function CompanyThemeCard({ company, onChanged }: { company: Organization; onChanged: () => Promise<void> }) {
  const t = useTranslations(texts);
  const wizard = useTranslations(wizardTexts);
  const [theme, setTheme] = useState(company.activityTheme ?? '');
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    adminApiFetch<{ themes: CustomTheme[] }>('/api/admin/themes').then((data) => setCustomThemes(data.themes)).catch(() => setCustomThemes([]));
  }, []);

  const options = [...builtInThemeOptions(wizard), ...customThemes.map(customThemeOption)];
  const selected = options.find((option) => option.id === theme) ?? options[0];

  const choose = async (next: string) => {
    if (next === theme) return;
    const previous = theme;
    setTheme(next);
    setSaved(false);
    setError(false);
    try {
      await saveActivityTheme(company._id, next);
      await onChanged();
      setSaved(true);
    } catch {
      setTheme(previous);
      setError(true);
    }
  };

  return (
    <Card style={{ padding: 24, gap: 14 }}>
      <div>
        <CardTitle>{t.title}</CardTitle>
        <Hint style={{ display: 'block', marginTop: 4 }}>{t.hint}</Hint>
      </div>
      <Row>
        <ThemeRow type="button" style={{ maxWidth: 360 }} onClick={() => setPicking(true)}>
          <ThemeRowSwatch>
            <ThemeSwatchTiny scene={selected.scene} road={selected.road} node={selected.node} image={selected.image} />
          </ThemeRowSwatch>
          <ThemeRowName>{selected.name}</ThemeRowName>
          <ThemeRowAction>{wizard.themeChange}</ThemeRowAction>
        </ThemeRow>
        {saved && <SavedNote text={t.saved} />}
      </Row>
      {error && <ErrorBox>{t.failed}</ErrorBox>}
      {picking && createPortal(
        <ThemePickerModal
          value={theme}
          options={options}
          canCreate={false}
          canManage={() => false}
          onChange={(id) => void choose(id)}
          onCreate={() => undefined}
          onEdit={() => undefined}
          onDelete={() => undefined}
          onClose={() => setPicking(false)}
          t={wizard}
        />,
        document.body,
      )}
    </Card>
  );
}
