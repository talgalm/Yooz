import { useId } from 'react';
import { useTranslations } from '../context/LanguageContext';
import { texts } from './ScoreHistogram.i18n';
import { bandColumns, bandEdges, labelAnchor, scalePosition, type ScoreBand } from './scoreBands';
import { Axis, BAR_AREA, Column, Columns, Empty, Figure, Head, Note, PassLine, Plot } from './ScoreHistogram.styled';

interface Props {
  bands: ScoreBand[];
  title: string;
  caption?: string;
  passMark?: number | null;
  untested?: number;
}

export default function ScoreHistogram({ bands, title, caption, passMark = null, untested = 0 }: Props) {
  const t = useTranslations(texts);
  const titleId = useId();
  const { columns, tested } = bandColumns(bands);
  const description = [
    title,
    ...columns.filter((column) => column.workers > 0).map((column) => t.band(column.from, column.to, column.workers)),
    ...(passMark === null ? [] : [t.passMark(passMark)]),
  ].join('. ');

  return (
    <Figure role="group" aria-labelledby={titleId}>
      <Head>
        <h5 id={titleId}>{title}</h5>
        {caption && <p>{caption}</p>}
      </Head>
      {tested === 0 ? (
        <Empty>{t.empty}</Empty>
      ) : (
        <>
          <Plot role="img" aria-label={description}>
            <Columns $count={columns.length}>
              {columns.map((column) => (
                <Column key={column.key}>
                  {column.workers > 0 && <span className="count">{column.workers}</span>}
                  <span className="bar" style={{ height: Math.round(column.share * BAR_AREA) }} />
                  {column.workers > 0 && (
                    <span className="tip">
                      <b>{t.workers(column.workers)}</b>
                      <small>{t.range(column.from, column.to)}</small>
                    </span>
                  )}
                </Column>
              ))}
            </Columns>
            {passMark !== null && (
              <PassLine style={{ insetInlineStart: `${scalePosition(passMark)}%` }}>
                <span className="label" style={{ justifyContent: labelAnchor(passMark) }}>{t.passMark(passMark)}</span>
                <span className="line" />
              </PassLine>
            )}
          </Plot>
          <Axis aria-hidden>
            {bandEdges(bands).map((edge) => <span key={edge} style={{ insetInlineStart: `${edge}%` }}>{edge}</span>)}
          </Axis>
        </>
      )}
      {untested > 0 && <Note>{t.untested(untested)}</Note>}
    </Figure>
  );
}
