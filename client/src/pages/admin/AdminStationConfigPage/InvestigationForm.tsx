import { useTranslations } from '../../../context/LanguageContext';
import { styled } from '@mui/material/styles';
import { Input, Select } from '../../../components/styled';
import FileUploadButton from '../../../components/FileUploadButton';
import { InlineRow, ItemPanel, ItemPanelHeader, ItemPanelTitle, SectionDescription, SubLabel, SmallOutlineButton, VerticalStack, FlexInput } from '../styled';
import {
  investigationPoints, investigationScenes, newRound, sampleInvestigation,
  type InvestigationSettings, type InvestigationRound,
} from '../../../utils/investigationStation';
import GameDesignSection from '../AdminGameConfigPage/GameDesignSection';
import InvestigationStation from '../../../components/stations/InvestigationStation';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { texts } from './InvestigationForm.i18n';

const Fields = styled('div')({
  display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 235px), 1fr))', gap: 12,
});
const Preview = styled('img')({ width: 60, height: 60, borderRadius: 8, objectFit: 'contain' });

function ImageField({ label, url, change }: { label: string; url: string; change: (url: string) => void }) {
  const t = useTranslations(texts);
  return (
    <div>
      <SubLabel>{label}</SubLabel>
      <InlineRow>
        {url && <Preview alt={label} src={url} />}
        <FileUploadButton accept="image/*" onUploaded={change} />
        {url && <SmallOutlineButton type="button" onClick={() => change('')}>{t.remove}</SmallOutlineButton>}
      </InlineRow>
    </div>
  );
}

interface Props {
  value: InvestigationSettings;
  onChange: (value: InvestigationSettings) => void;
  stationName: string;
}

export default function InvestigationForm({ value, onChange, stationName }: Props) {
  const t = useTranslations(texts);
  const previewKey = useDebouncedValue(JSON.stringify([stationName, value.title, value.introLabel, value.instructions,
    value.startLabel, value.packageUrl, value.rounds[0]?.imageUrl, value.rounds[0]?.options.length]), 500);
  const update = (patch: Partial<InvestigationSettings>) => onChange({ ...value, ...patch });
  const edit = (index: number, patch: Partial<InvestigationRound>) =>
    update({ rounds: value.rounds.map((round, i) => i === index ? { ...round, ...patch } : round) });
  const move = (index: number, offset: number) => {
    const rounds = [...value.rounds];
    rounds.splice(index + offset, 0, ...rounds.splice(index, 1));
    update({ rounds });
  };
  const field = (key: 'title' | 'introLabel' | 'instructions' | 'startLabel' | 'finishTitle' | 'finishText' | 'continueLabel') => (
    <div key={key}>
      <SubLabel>{t[key]}</SubLabel>
      <Input aria-label={t[key]} value={value[key]} onChange={e => update({ [key]: e.target.value })} />
    </div>
  );

  return (
    <VerticalStack>
      <ItemPanelHeader>
        <label>
          <SubLabel>{t.points}</SubLabel>
          <Input type="number" min={investigationPoints.min} max={investigationPoints.max} value={value.points}
            aria-label={t.points} onChange={e => update({ points: Number(e.target.value) })} />
        </label>
        <SmallOutlineButton type="button" onClick={() => {
          if (window.confirm(t.replace)) onChange({ ...sampleInvestigation(), points: value.points });
        }}>{t.sample}</SmallOutlineButton>
      </ItemPanelHeader>
      <Fields>{field('title')}{field('introLabel')}{field('instructions')}{field('startLabel')}</Fields>
      <GameDesignSection value={value.design} onChange={design => update({ design })} gameType="investigation"
        embedded={{
          theme: value.investigationTheme,
          select: investigationTheme => update({ investigationTheme }),
          preview: <InvestigationStation key={previewKey} name={stationName} onComplete={() => {}}
            settings={{ ...value, design: value.investigationTheme === 'custom' ? value.design : {}, rounds: [{ ...value.rounds[0], question: t.question, options: value.rounds[0]?.options.length === 3 ? ['1', '2', '3'] : ['1', '2'], correct: 0 }] }} />,
        }} />
      <SectionDescription>{t.mediaHelp}</SectionDescription>
      <Fields>
        <ImageField label={t.packageUrl} url={value.packageUrl} change={packageUrl => update({ packageUrl })} />
        <ImageField label={t.finishImageUrl} url={value.finishImageUrl} change={finishImageUrl => update({ finishImageUrl })} />
      </Fields>
      <SectionDescription>{t.help}</SectionDescription>
      {value.rounds.map((row, index) => (
        <ItemPanel key={index}>
          <VerticalStack>
            <ItemPanelHeader>
              <ItemPanelTitle>{t.floor} {index + 1}</ItemPanelTitle>
              <InlineRow>
                <SmallOutlineButton type="button" aria-label={t.up} disabled={!index} onClick={() => move(index, -1)}>↑</SmallOutlineButton>
                <SmallOutlineButton type="button" aria-label={t.down} disabled={index === value.rounds.length - 1} onClick={() => move(index, 1)}>↓</SmallOutlineButton>
                <SmallOutlineButton type="button" disabled={value.rounds.length === 1}
                  onClick={() => update({ rounds: value.rounds.filter((_, i) => i !== index) })}>{t.remove}</SmallOutlineButton>
              </InlineRow>
            </ItemPanelHeader>
            <Fields>
              <Input placeholder={t.location} aria-label={t.location} value={row.location} onChange={e => edit(index, { location: e.target.value })} />
              {value.investigationTheme === 'case47' && <Select aria-label={t.scene} disabled={!!row.imageUrl} value={row.scene}
                onChange={e => edit(index, { scene: e.target.value as InvestigationRound['scene'] })}>
                {investigationScenes.map(scene => <option key={scene} value={scene}>{t[scene]}</option>)}
              </Select>}
              <ImageField label={t.imageUrl} url={row.imageUrl} change={imageUrl => edit(index, { imageUrl })} />
            </Fields>
            <Input placeholder={t.question} aria-label={t.question} value={row.question} onChange={e => edit(index, { question: e.target.value })} />
            {row.options.map((answer, i) => (
              <InlineRow key={i}>
                <input type="radio" name={'correct-' + index} aria-label={t.correct + ' ' + (i + 1)}
                  checked={row.correct === i} onChange={() => edit(index, { correct: i })} />
                <FlexInput value={answer} aria-label={t.answer + ' ' + (i + 1)} placeholder={t.answer + ' ' + (i + 1)}
                  onChange={e => edit(index, { options: row.options.map((option, pos) => pos === i ? e.target.value : option) })} />
              </InlineRow>
            ))}
            <SmallOutlineButton type="button" onClick={() => edit(index, row.options.length === 2
              ? { options: [...row.options, ''] }
              : { options: row.options.slice(0, 2), correct: row.correct === 2 ? -1 : row.correct })}>
              {row.options.length === 2 ? t.third : t.removeThird}
            </SmallOutlineButton>
            <Input placeholder={t.explanation} aria-label={t.explanation} value={row.explanation} onChange={e => edit(index, { explanation: e.target.value })} />
          </VerticalStack>
        </ItemPanel>
      ))}
      <SmallOutlineButton type="button" onClick={() => update({ rounds: [...value.rounds, newRound()] })}>{t.add}</SmallOutlineButton>
      <Fields>{field('finishTitle')}{field('finishText')}{field('continueLabel')}</Fields>
    </VerticalStack>
  );
}
