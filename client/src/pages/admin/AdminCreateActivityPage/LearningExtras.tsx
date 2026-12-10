import type { ChangeEvent } from 'react';
import { useTranslations } from '../../../context/LanguageContext';
import FileUploadButton from '../../../components/FileUploadButton';
import { Input, Select, SelectionButton, SelectionGroup } from '../../../components/styled';
import { SectionDescription, SectionLabelSmall } from '../styled';
import { MAX_TOPIC_MEDIA, mediaKindOfUrl, type LearningSettings, type RefreshSettings, type RetestFormat, type TopicMedia } from '../../../utils/learning';
import { Check, Divider, Field, Grid, MediaList, MediaRow, MediaThumb, RemoveButton, SubTitle, Toggle } from './LearningSection.styled';
import { texts } from './LearningExtras.i18n';

const FORMATS: RetestFormat[] = ['trivia', 'trueFalse', 'mixed'];
const ROUND_OPTIONS = [1, 2, 3];

interface LearningExtrasProps {
  value: LearningSettings;
  onChange: (next: LearningSettings) => void;
}

function clampedNumber(raw: string, min: number, max: number, fallback: number): number {
  const parsed = Number(raw);
  return raw !== '' && Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.round(parsed))) : fallback;
}

export default function LearningExtras({ value, onChange }: LearningExtrasProps) {
  const t = useTranslations(texts);
  const set = <K extends keyof LearningSettings>(key: K, next: LearningSettings[K]) => onChange({ ...value, [key]: next });
  const setRefresh = (patch: Partial<RefreshSettings>) => set('refresh', { ...value.refresh, ...patch });
  const setMedia = (index: number, patch: Partial<TopicMedia>) => set('topicMedia', value.topicMedia.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const addMedia = (url: string, file?: File) => {
    if (value.topicMedia.length >= MAX_TOPIC_MEDIA) return;
    set('topicMedia', [...value.topicMedia, { topic: '', url, kind: mediaKindOfUrl(url, file?.type), caption: '' }]);
  };

  return (
    <>
      <Divider />
      <SubTitle>{t.retestTitle}</SubTitle>
      <Field as="div">
        <SectionLabelSmall style={{ marginBottom: 0 }}>{t.format}</SectionLabelSmall>
        <SelectionGroup>
          {FORMATS.map((format) => (
            <SelectionButton key={format} type="button" selected={value.retestFormat === format} onClick={() => set('retestFormat', format)}>
              {t[`format_${format}`]}
            </SelectionButton>
          ))}
        </SelectionGroup>
        <SectionDescription style={{ margin: 0 }}>{t.formatHint}</SectionDescription>
      </Field>
      <Field>
        <SectionLabelSmall style={{ marginBottom: 0 }}>{t.rounds}</SectionLabelSmall>
        <Select value={value.rounds} onChange={(e) => set('rounds', Number(e.target.value))} style={{ maxWidth: 220 }}>
          {ROUND_OPTIONS.map((count) => <option key={count} value={count}>{t.roundsOption(count)}</option>)}
        </Select>
        <SectionDescription style={{ margin: 0 }}>{t.roundsHint}</SectionDescription>
      </Field>

      <Divider />
      <SubTitle>{t.mediaTitle}</SubTitle>
      <Toggle>
        <Check type="checkbox" checked={value.lessonMedia} onChange={(e) => set('lessonMedia', e.target.checked)} />
        {t.lessonMedia}
      </Toggle>
      <SectionDescription style={{ margin: '-8px 0 0' }}>{t.lessonMediaHint}</SectionDescription>
      {value.lessonMedia && (
        <Field as="div">
          <SectionLabelSmall style={{ marginBottom: 0 }}>{t.topicMedia}</SectionLabelSmall>
          {value.topicMedia.length > 0 && (
            <MediaList>
              {value.topicMedia.map((item, index) => (
                <MediaRow key={`${item.url}-${index}`}>
                  <MediaThumb>{item.kind === 'image' ? <img src={item.url} alt="" /> : <span>{t.video}</span>}</MediaThumb>
                  <Input aria-label={t.topicLabel} placeholder={t.topicLabel} value={item.topic} maxLength={80} onChange={(e: ChangeEvent<HTMLInputElement>) => setMedia(index, { topic: e.target.value })} />
                  <Input className="wide" aria-label={t.captionLabel} placeholder={t.captionLabel} value={item.caption} maxLength={140} onChange={(e: ChangeEvent<HTMLInputElement>) => setMedia(index, { caption: e.target.value })} />
                  <RemoveButton className="wide" type="button" aria-label={t.removeLabel(item.topic)} onClick={() => set('topicMedia', value.topicMedia.filter((_, i) => i !== index))}>{t.remove}</RemoveButton>
                </MediaRow>
              ))}
            </MediaList>
          )}
          {value.topicMedia.length < MAX_TOPIC_MEDIA
            ? <div><FileUploadButton accept="image/*,video/*" folder="learning" label={t.addMedia} uploadingLabel={t.uploading} onUploaded={addMedia} /></div>
            : <SectionDescription style={{ margin: 0 }}>{t.mediaFull}</SectionDescription>}
        </Field>
      )}

      <Divider />
      <SubTitle>{t.refreshTitle}</SubTitle>
      <Toggle>
        <Check type="checkbox" checked={value.refresh.enabled} onChange={(e) => setRefresh({ enabled: e.target.checked })} />
        {t.refresh}
      </Toggle>
      <SectionDescription style={{ margin: '-8px 0 0' }}>{t.refreshHint}</SectionDescription>
      {value.refresh.enabled && (
        <Grid>
          <Field>
            <SectionLabelSmall style={{ marginBottom: 0 }}>{t.refreshDays}</SectionLabelSmall>
            <Input type="number" min={7} max={365} defaultValue={value.refresh.afterDays} onBlur={(e) => setRefresh({ afterDays: clampedNumber(e.target.value, 7, 365, value.refresh.afterDays) })} />
          </Field>
          <Field>
            <SectionLabelSmall style={{ marginBottom: 0 }}>{t.refreshQuestions}</SectionLabelSmall>
            <Input type="number" min={3} max={8} defaultValue={value.refresh.questions} onBlur={(e) => setRefresh({ questions: clampedNumber(e.target.value, 3, 8, value.refresh.questions) })} />
          </Field>
        </Grid>
      )}
    </>
  );
}
