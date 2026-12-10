import { CompanyIcon } from './AdminCompaniesTab.icons';
import type { texts } from './CompanySchedule.i18n';
import { AgentSideCard, AgentStepper } from './CompanySchedule.styled';
import { dayMonthOf } from './scheduleFormat';
import type { AgentPlan } from './agentPlan';

type Texts = typeof texts.he;
type StepState = 'ok' | 'now' | 'alert';

export function AgentSteps({ plan, locale, t }: { plan: AgentPlan; locale: string; t: Texts }) {
  const { files, topicWeeks, built } = plan;
  const dates = topicWeeks.map((week) => dayMonthOf(week.publishAt ?? week.slot, locale));
  let buildState: StepState = 'ok';
  let buildNote = t.builtAll(built.total);
  if (built.working) {
    buildState = 'now';
    buildNote = t.builtOf(built.ready, built.total);
  } else if (built.failed > 0) {
    buildState = 'alert';
    buildNote = `${t.builtOf(built.ready, built.total)} · ${t.builtFailed(built.failed)}`;
  }
  const steps: { label: string; note: string; state: StepState }[] = [
    { label: t.stepRead, note: t.filesCount(files.length), state: 'ok' },
    { label: t.stepSplit, note: t.fileTopics(topicWeeks.length), state: 'ok' },
    { label: t.stepDates, note: t.dateRange(dates[0], dates[dates.length - 1]), state: 'ok' },
    ...(built.total > 0 ? [{ label: t.stepBuild, note: buildNote, state: buildState }] : []),
  ];
  return (
    <AgentStepper aria-label={t.stepsLabel}>
      {steps.map((step, index) => (
        <li key={step.label} className={step.state} aria-current={step.state === 'now' ? 'step' : undefined}>
          <span className="circle" aria-hidden>
            {step.state === 'ok' && <CompanyIcon name="check" size={14} stroke={2.6} />}
            {step.state === 'now' && index + 1}
            {step.state === 'alert' && <CompanyIcon name="alert" size={14} stroke={2.4} />}
          </span>
          <span className="label">
            {step.label}
            <small><bdi>{step.note}</bdi></small>
          </span>
        </li>
      ))}
    </AgentStepper>
  );
}

export function AgentSide({ plan, t }: { plan: AgentPlan; t: Texts }) {
  const several = plan.files.length > 1;
  return (
    <AgentSideCard aria-labelledby="agent-read-title">
      <h4 id="agent-read-title">{t.readTitle}</h4>
      <ul>
        {plan.files.map((file) => (
          <li key={file.title} className="file">
            <span className="icon" aria-hidden><CompanyIcon name="file" size={15} /></span>
            <span>
              <bdi>{file.title}</bdi>
              <small>{`${t.fileTopics(file.topics)} · ${t.fileWeeks(file.weeks)}`}</small>
            </span>
          </li>
        ))}
      </ul>
      {plan.topicWeeks.length > 0 && (
        <div className="rules">
          <h4>{t.rulesTitle}</h4>
          <ul>
            <li>{t.ruleOne}</li>
            {several && <li>{t.ruleTurns}</li>}
            {several && <li>{t.ruleOldest}</li>}
            <li>{t.ruleNoRepeat}</li>
          </ul>
        </div>
      )}
    </AgentSideCard>
  );
}
