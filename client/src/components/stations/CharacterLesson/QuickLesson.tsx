import { useState } from 'react';
import { quickSteps, type LessonQuestion } from '../../../utils/characterLesson';
import { CheckIcon, CrossIcon } from './CharacterLesson.icons';
import { CharacterFace, CharacterPicture, stillMotion, type LessonViewProps } from './parts';
import { Action, Answer, Badge, Column, Foot, FootNote, Opening, PointList, QuestionCard, Reaction, Remember, Speaker, StepBody, Steps } from './styled';

function answerClass(index: number, picked: number | null, correct: number): string | undefined {
  if (picked === null) return undefined;
  if (index === correct) return 'right';
  return index === picked ? 'wrong' : undefined;
}

const scrollToReaction = (reaction: HTMLElement | null) => reaction?.scrollIntoView({ block: 'end', behavior: stillMotion() ? 'auto' : 'smooth' });

function CheckQuestion({ question, picked, onPick }: { question: LessonQuestion; picked: number | null; onPick: (index: number) => void }) {
  return (
    <QuestionCard>
      <h3 id="lesson-question">{question.text}</h3>
      <div role="group" aria-labelledby="lesson-question">
        {question.answers.map((answer, index) => {
          const state = answerClass(index, picked, question.correct);
          return (
            <Answer key={index} type="button" className={state} disabled={picked !== null} aria-pressed={picked === index} onClick={() => onPick(index)}>
              {answer}
              {state === 'right' && <CheckIcon />}
              {state === 'wrong' && <CrossIcon />}
            </Answer>
          );
        })}
      </div>
    </QuestionCard>
  );
}

export default function QuickLesson({ lesson, t, onDone }: LessonViewProps) {
  const steps = quickSteps(lesson);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const step = steps[at];
  const isLast = at === steps.length - 1;
  const { question } = lesson;
  const isRight = question !== null && picked === question.correct;
  const waitsForAnswer = step === 'check' && picked === null;

  return (
    <Column>
      <Steps>
        {steps.map((name, index) => (
          <li key={name} className={index === at ? 'on' : index < at ? 'done' : undefined} aria-current={index === at ? 'step' : undefined}>{t.steps[name]}</li>
        ))}
      </Steps>
      <StepBody key={step}>
        {step === 'see' && (
          <Opening>
            <div className={lesson.characterImage ? 'photo' : 'photo letter'}>{lesson.characterImage ? <CharacterPicture character={lesson} /> : <CharacterFace character={lesson} size={150} />}</div>
            <p className="who">{[lesson.characterName, lesson.characterRole].filter(Boolean).join(', ')}</p>
            <h2>{lesson.title}</h2>
            {lesson.intro && <p className="intro">{lesson.intro}</p>}
          </Opening>
        )}
        {step === 'learn' && (
          <>
            <Speaker><CharacterFace character={lesson} size={60} /><p>{t.learnTitle}</p></Speaker>
            <PointList>
              {lesson.points.map((point, index) => (
                <li key={index}>
                  <Badge className="small" aria-hidden>{index + 1}</Badge>
                  <div>{point.title && <b>{point.title}</b>}<p>{point.text}</p></div>
                </li>
              ))}
            </PointList>
          </>
        )}
        {step === 'check' && question && (
          <>
            <Speaker><CharacterFace character={lesson} size={60} /><p>{t.ask}</p></Speaker>
            <CheckQuestion question={question} picked={picked} onPick={setPicked} />
            {picked !== null && (
              <Reaction ref={scrollToReaction} role="status" className={isRight ? 'right' : undefined}>
                <CharacterFace character={lesson} size={36} />
                <span><b>{isRight ? t.right : t.wrong}</b> {question.explanation || (isRight ? '' : `${t.rightAnswer}: ${question.answers[question.correct]}`)}</span>
              </Reaction>
            )}
          </>
        )}
        {step === 'remember' && (
          <Remember>
            <CharacterFace character={lesson} size={132} />
            <h3>{t.rememberTitle}</h3>
            <p>{lesson.takeaway}</p>
          </Remember>
        )}
      </StepBody>
      <Foot>
        <Action type="button" disabled={waitsForAnswer} onClick={() => (isLast ? onDone() : setAt(at + 1))}>{isLast ? t.done : t.goOn}</Action>
        {step === 'check' && <FootNote>{t.notScored}</FootNote>}
      </Foot>
    </Column>
  );
}
