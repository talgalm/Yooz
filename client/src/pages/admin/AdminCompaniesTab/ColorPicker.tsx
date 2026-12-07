import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminCompaniesTab.i18n';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import { COMPANY_COLORS } from './companyColors';
import { Swatch, Swatches } from './styled';

export default function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const t = useTranslations(texts);
  return (
    <Swatches role="radiogroup" aria-label={t.color}>
      {COMPANY_COLORS.map((color, i) => (
        <Swatch
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={t.colorNames[i] ?? color}
          title={t.colorNames[i] ?? color}
          $color={color}
          $active={value === color}
          onClick={() => onChange(color)}
        >
          {value === color && <CompanyIcon name="check" size={18} stroke={2.6} />}
        </Swatch>
      ))}
    </Swatches>
  );
}
