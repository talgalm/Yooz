import { useMemo } from 'react';
import RoadmapView from '../StoryModulePage/RoadmapView';
import type { WorkerWeekly, WorkerWeeklyMap } from './learningAreaApi';
import type { texts } from './WorkerHome.i18n';
import { CalendarIcon, CheckIcon, ClockIcon } from './WorkerHome.icons';
import { dayLabel, timeLabel } from './workerFormat';
import { MapArea, MapBody, MapButton, MapCard, MapError, MapNext, MapSeal } from './WorkerHome.styled';

type Texts = typeof texts.he;
type MapState = 'progress' | 'new' | 'finished' | 'none';

const PLACEHOLDER_STATIONS = ['1', '2', '3', '4', '5'];
const NO_TEXTS: Record<string, string> = {};
const ignore = () => undefined;

function stateOf(weekly: WorkerWeekly | null): MapState {
  if (!weekly) return 'none';
  if (weekly.done) return 'finished';
  return weekly.progress ? 'progress' : 'new';
}

interface Props {
  weekly: WorkerWeekly | null;
  companyMap?: Omit<WorkerWeeklyMap, 'stationIds'>;
  next: { at: string; notify: boolean } | null;
  locale: string;
  t: Texts;
  starting: boolean;
  error: string | null;
  onStart: (id: string) => void;
}

export default function WeeklyMapCard({ weekly, companyMap, next, locale, t, starting, error, onStart }: Props) {
  const state = stateOf(weekly);
  const items = useMemo(() => (weekly?.map.stationIds ?? PLACEHOLDER_STATIONS).map((_id) => ({ _id })), [weekly]);
  const total = items.length;
  const done = weekly?.progress?.done ?? 0;
  const position = { progress: { current: done, completed: done }, new: { current: 0, completed: 0 }, finished: { current: total - 1, completed: total }, none: { current: 0, completed: 0 } }[state];
  const design = weekly?.map ?? companyMap;
  const nextLine = next ? { day: dayLabel(next.at, locale, 'long'), time: timeLabel(next.at, locale) } : null;

  return (
    <MapCard>
      <MapArea look={state === 'finished' ? 'dim' : state === 'none' ? 'blur' : 'clear'} aria-hidden>
        <div className="roadmap">
          <RoadmapView
            preview
            items={items}
            currentItemIndex={position.current}
            completedCount={position.completed}
            currentPoints={weekly?.points ?? 0}
            showFootsteps={false}
            onFootstepsComplete={ignore}
            onNodeTap={ignore}
            onLogout={ignore}
            popupModal={null}
            t={NO_TEXTS}
            theme={design?.theme ?? undefined}
            customTheme={design?.customTheme ?? undefined}
            activeLabel={state === 'progress' ? t.mapHere : state === 'new' ? t.mapStartHere : undefined}
          />
        </div>
        {state === 'finished' && (
          <MapSeal tone="done">
            <span className="seal"><CheckIcon size={44} weight={3} /></span>
            <b className="num">{t.mapAllStations(total)}</b>
          </MapSeal>
        )}
        {state === 'none' && (
          <MapSeal tone="wait">
            <span className="seal"><ClockIcon size={40} /></span>
          </MapSeal>
        )}
      </MapArea>
      <MapBody>
        {weekly && state !== 'finished' && (
          <>
            <h2 dir="auto">{weekly.name}</h2>
            <p className="num">{state === 'progress' ? t.mapProgress(done, total, weekly.points) : t.mapNew(total)}</p>
            <MapButton type="button" disabled={starting} onClick={() => onStart(weekly.id)}>
              {starting ? t.starting : state === 'progress' ? t.mapContinue : t.mapStart}
            </MapButton>
            {error && <MapError role="alert">{error}</MapError>}
          </>
        )}
        {weekly && state === 'finished' && (
          <>
            <h2>{t.mapFinishedTitle}</h2>
            <p className="num"><bdi>{weekly.name}</bdi>{` · ${t.points(weekly.points)}`}</p>
            {nextLine && <MapNext className="num"><CalendarIcon size={20} />{t.mapNextOpens(nextLine.day, nextLine.time)}</MapNext>}
          </>
        )}
        {!weekly && (
          <>
            <h2>{nextLine ? t.mapFirstTitle : t.mapNoneTitle}</h2>
            {next?.notify && <p>{t.mapEmailed}</p>}
            {nextLine && <MapNext className="num"><CalendarIcon size={20} />{t.mapFirstOpens(nextLine.day, nextLine.time)}</MapNext>}
          </>
        )}
      </MapBody>
    </MapCard>
  );
}
