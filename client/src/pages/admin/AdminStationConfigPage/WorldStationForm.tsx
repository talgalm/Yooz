import { styled } from '@mui/material/styles';
import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './WorldStationForm.i18n';
import FileUploadButton from '../../../components/FileUploadButton';
import { Input } from '../../../components/styled';
import { SectionLabel, SectionLabelNoMargin, SectionDescription, SubLabel, VerticalStack, InlineRowGap12, UrlInput } from '../styled';
import { WORLD_FIND_POINTS, WORLD_LABEL_MAX_CHARS, WORLD_SKIP_SECONDS, WORLD_WALK_METERS, type WorldStationSettings } from '../../../utils/worldStation';

const NumberField = styled('label')({
  display: 'flex',
  flexDirection: 'column',
  maxWidth: 220,
});

const TextArea = styled('textarea')({
  width: '100%',
  padding: '12px 14px',
  fontSize: 14,
  border: '1px solid #d8dce5',
  borderRadius: 10,
  outline: 'none',
  background: '#ffffff',
  color: '#1a1a2e',
  fontFamily: 'inherit',
  resize: 'vertical',
  minHeight: 80,
  boxSizing: 'border-box',
  '&:focus': { borderColor: '#6c5ce7' },
});

interface WorldStationFormProps {
  value: WorldStationSettings;
  onChange: (next: WorldStationSettings) => void;
}

export default function WorldStationForm({ value, onChange }: WorldStationFormProps) {
  const t = useTranslations(texts);
  const update = (patch: Partial<WorldStationSettings>) => onChange({ ...value, ...patch });

  return (
    <VerticalStack>
      <SectionLabelNoMargin>{t.sceneSection}</SectionLabelNoMargin>
      <SectionDescription>{t.sceneHelp}</SectionDescription>
      <Input
        aria-label={t.signPlaceholder}
        placeholder={t.signPlaceholder}
        maxLength={WORLD_LABEL_MAX_CHARS}
        value={value.sign}
        onChange={e => update({ sign: e.target.value })}
      />
      <Input
        placeholder={t.documentLabelPlaceholder}
        maxLength={WORLD_LABEL_MAX_CHARS}
        value={value.documentLabel}
        onChange={(e) => update({ documentLabel: e.target.value })}
      />

      <SectionLabel>{t.walkSection}</SectionLabel>
      <SectionDescription>{t.walkHelp}</SectionDescription>
      <NumberField>
        <SubLabel>{t.walkMeters}</SubLabel>
        <Input
          type="number"
          min={WORLD_WALK_METERS.min}
          max={WORLD_WALK_METERS.max}
          value={value.walkMeters || ''}
          onChange={(e) => update({ walkMeters: e.target.value === '' ? 0 : Number(e.target.value) })}
        />
      </NumberField>

      <SectionLabel>{t.skipSection}</SectionLabel>
      <SectionDescription>{t.skipHelp}</SectionDescription>
      <NumberField>
        <SubLabel>{t.skipAfterSeconds}</SubLabel>
        <Input
          type="number"
          min={WORLD_SKIP_SECONDS.min}
          max={WORLD_SKIP_SECONDS.max}
          value={value.skipAfterSeconds || ''}
          onChange={(e) => update({ skipAfterSeconds: e.target.value === '' ? 0 : Number(e.target.value) })}
        />
      </NumberField>

      <SectionLabel>{t.scoreSection}</SectionLabel>
      <NumberField>
        <SubLabel>{t.findPoints}</SubLabel>
        <Input
          type="number"
          min={WORLD_FIND_POINTS.min}
          max={WORLD_FIND_POINTS.max}
          value={String(value.findPoints)}
          onChange={(e) => update({ findPoints: e.target.value === '' ? 0 : Number(e.target.value) })}
        />
      </NumberField>

      <SectionLabel>{t.screenSection}</SectionLabel>
      <Input placeholder={t.titlePlaceholder} value={value.title} onChange={(e) => update({ title: e.target.value })} />
      <TextArea placeholder={t.instructionsPlaceholder} value={value.instructions} onChange={(e) => update({ instructions: e.target.value })} />

      <SectionLabel>{t.finishSection}</SectionLabel>
      <SectionDescription>{t.finishHelp}</SectionDescription>
      <Input placeholder={t.finishTitlePlaceholder} value={value.finishTitle} onChange={(e) => update({ finishTitle: e.target.value })} />
      <TextArea placeholder={t.finishTextPlaceholder} value={value.finishText} onChange={(e) => update({ finishText: e.target.value })} />
      <InlineRowGap12>
        <FileUploadButton accept="image/*" onUploaded={(url) => update({ finishImageUrl: url })} />
        <UrlInput placeholder={t.finishImagePlaceholder} value={value.finishImageUrl} onChange={(e) => update({ finishImageUrl: e.target.value })} />
      </InlineRowGap12>
    </VerticalStack>
  );
}
