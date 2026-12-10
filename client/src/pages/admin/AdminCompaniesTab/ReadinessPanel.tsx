import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './CompanyKnowledge.i18n';
import { Panel } from './CompanyKnowledge.styled';
import type { CompanyKnowledgeData } from './knowledgeApi';
import { percent, scoreTone } from './knowledgeFormat';
import { AxisLabels, Bar, BAND_COLORS, ChartHead, ChartNote, Column, Kpi, Kpis, Layout, Meter, Plot, type Band } from './ReadinessPanel.styled';

const bandOf = (from: number): Band => (from < 60 ? 'weak' : from < 80 ? 'ok' : 'strong');

export default function ReadinessPanel({ data, audienceName, weekly }: { data: CompanyKnowledgeData; audienceName: string; weekly: boolean }) {
  const t = useTranslations(texts);
  const { histogram, totals, workers } = data;
  const tested = workers.filter((w) => w.summary.level !== null);
  const average = tested.length ? tested.reduce((sum, w) => sum + (w.summary.level ?? 0), 0) / tested.length : null;
  const scopeName = histogram.scope ? audienceName : t.histogramWhole;
  const max = Math.max(1, ...histogram.buckets.map((b) => b.workers));
  const anyScore = histogram.buckets.some((b) => b.workers > 0);
  const label = (from: number, to: number) => `${Math.round(from)}-${Math.round(to)}`;

  return (
    <Panel>
      <Layout>
        <Kpis>
          {weekly && <Kpi>
            <span className="label">{t.readinessTitle}</span>
            {totals.readiness === null ? <span className="value none">{t.readinessNone}</span> : (
              <>
                <span className="value">{percent(totals.readiness)}</span>
                <Meter aria-hidden><span style={{ width: `${totals.readiness}%` }} /></Meter>
              </>
            )}
            <small>{t.readinessSub}</small>
          </Kpi>}
          <Kpi>
            <span className="label">{t.averageTitle}</span>
            {average === null ? <span className="value none">{t.averageNone}</span> : <span className={`value ${scoreTone(average)}`}>{percent(average)}</span>}
            {average !== null && <small>{t.averageSub(tested.length)}</small>}
          </Kpi>
        </Kpis>

        <div>
          <ChartHead>
            <div>
              <h4>{t.histogramTitle(scopeName)}</h4>
              <p>{t.histogramSub}</p>
            </div>
          </ChartHead>
          {anyScore ? (
            <>
              <Plot role="img" aria-label={histogram.buckets.map((b) => t.histogramBar(Math.round(b.from), Math.round(b.to), b.workers, null)).join('; ')}>
                {histogram.buckets.map((bucket) => {
                  const color = BAND_COLORS[bandOf(bucket.from)];
                  const height = (bucket.workers / max) * 100;
                  return (
                    <Column key={bucket.from} title={t.histogramBar(Math.round(bucket.from), Math.round(bucket.to), bucket.workers, null)}>
                      {bucket.workers > 0 && <span className="count" style={{ bottom: `calc(${height}% + 4px)` }}>{bucket.workers}</span>}
                      <Bar style={{ height: `${height}%` }}>
                        {bucket.workers > 0 && <span style={{ flexGrow: 1, background: color }} />}
                      </Bar>
                    </Column>
                  );
                })}
              </Plot>
              <AxisLabels aria-hidden>
                {histogram.buckets.map((bucket) => <span key={bucket.from}><bdi>{label(bucket.from, bucket.to)}</bdi></span>)}
              </AxisLabels>
              {histogram.untested > 0 && <ChartNote>{t.histogramUntested(histogram.untested)}</ChartNote>}
            </>
          ) : <ChartNote>{t.histogramEmpty}</ChartNote>}
        </div>
      </Layout>
    </Panel>
  );
}
