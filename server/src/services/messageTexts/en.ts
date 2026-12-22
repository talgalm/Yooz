import type { MessageTexts } from './types';

export const en: MessageTexts = {
  dateLocale: 'en-GB',
  excelNames: ['en', 'eng', 'english', 'אנגלית', 'אנג'],
  list: (items) => items.join(', '),
  hello: (name) => `Hi ${name},`,
  hey: (name) => `Hi ${name},`,
  helloAll: 'Hi,',
  ignoreIfNotAsked: 'If you did not ask for it, you can ignore this message.',
  inMinutes: (minutes) => `in ${minutes} minutes`,
  inHours: (hours) => (hours === 1 ? 'in an hour' : `in ${hours} hours`),
  inDays: (days) => (days === 1 ? 'tomorrow' : `in ${days} days`),
  rightAfterReading: 'right after you read it',
  takeUntil: (due) => `You can take it until ${due}.`,
  names: { retest: 'Retest', refresh: 'Refresh quiz', round: 'round', general: 'General' },
  quiz: { true: 'True', false: 'False', whereGoes: (label) => `Where does "${label}" go?` },
  lesson: {
    subject: (testName, again) => (again ? `A new explanation after "${testName}"` : `A short read after "${testName}"`),
    opening: (kind, topics) => {
      if (kind === 'refresh') return `The refresh quiz showed that a few topics need another look: ${topics}. We prepared a short piece on them.`;
      if (kind === 'again') return `Another chance: we prepared a new explanation, from a different angle, on ${topics}.`;
      return `Following your last game, we prepared a short piece to help you strengthen these topics: ${topics}.`;
    },
    quizComing: (when) => `A short quiz will be sent to you ${when}.`,
    sms: (name, testName, link) => `Hi ${name}, we prepared a short read for you after "${testName}": ${link}`,
    button: 'Read it',
  },
  refresh: {
    subject: (testName, reminder) => (reminder ? 'Reminder: your refresh quiz is waiting' : `Time for a short refresh: ${testName}`),
    notYet: (topics) => `You have not taken the refresh quiz on ${topics} yet.`,
    intro: (testName, questionCount, topics) => `Some time has passed since you passed "${testName}". A short quiz of ${questionCount} questions checks that ${topics} are still fresh.`,
    sms: {
      dated: (reminder, due, link) => `${reminder ? 'Reminder: a' : 'A'} refresh quiz is waiting for you until ${due}: ${link}`,
      plain: (reminder, link) => `${reminder ? 'Reminder: a' : 'A'} refresh quiz is waiting for you: ${link}`,
    },
    button: 'Start the quiz',
  },
  retest: {
    subject: (reminder) => (reminder ? 'Reminder: your short quiz is waiting' : 'A short quiz is waiting for you'),
    opening: (topics, reminder) => (reminder ? `You have not taken the short quiz on ${topics} yet.` : `The short quiz on ${topics} is waiting for you.`),
    lessonFirst: 'The quiz opens once you have read the short lesson, which is waiting in your area.',
    sms: {
      dated: (reminder, due, link) => `${reminder ? 'Reminder: your' : 'Your'} short retest is waiting for you until ${due}: ${link}`,
      plain: (reminder, link) => `${reminder ? 'Reminder: your' : 'Your'} short retest is waiting for you: ${link}`,
    },
    button: 'Start the quiz',
  },
  instructions: {
    missionTitle: 'The quiz',
    questions: (questionCount, topics) => (topics ? `${questionCount} questions on ${topics}` : `${questionCount} questions`),
    onlyOnce: 'You can take the quiz only once',
    guidelinesTitle: 'Before you start',
    secondsEach: (seconds) => `You have ${seconds} seconds for each question`,
    passMark: (passMark) => `You need at least ${passMark}% to pass`,
    button: 'Start the quiz',
  },
  passwordReset: {
    subject: 'Reset the password of your personal area',
    lines: [
      'We got a request to reset the password of your personal area. The link below lets you choose a new one and is valid for an hour.',
      'If you did not ask for it, you can ignore this message. Your password stays as it is.',
    ],
    sms: (link) => `Reset your personal area password: ${link}`,
    button: 'Choose a new password',
  },
  personalLink: {
    subject: 'The link to your personal area',
    why: 'You asked for the link to your personal area again. Your lessons, the quiz waiting for you and your results are there.',
    sms: (name, link) => `Hi ${name}, the link to your personal area: ${link}`,
    button: 'To my area',
  },
  contactReport: {
    subject: (name) => `Remedial learning did not end successfully - ${name}`,
    intro: (name, contact) => `The remedial learning of ${name} (${contact}) did not end successfully.`,
    test: (testName, fromRefresh) => `Test: ${testName}${fromRefresh ? ' (started from a refresh quiz)' : ''}`,
    scores: (first, retest, passMark) => `Scores: ${retest === null ? `first test ${first}%, the retest was not taken, pass mark ${passMark}%` : `first test ${first}%, retest ${retest}%, pass mark ${passMark}%`}`,
    done: (lessonOpened, retestDone, due) => {
      const lesson = `A personal lesson was sent (${lessonOpened ? 'opened' : 'not opened'})`;
      return `What was done: ${retestDone ? `${lesson}, and a retest was taken.` : `${lesson}, and a retest was sent but not taken${due ? ` by ${due}` : ''}.`}`;
    },
    rounds: (rounds) => `Rounds: ${rounds}. You can start another round from the report.`,
    weakTopics: (topics) => `Topics that are still weak: ${topics}`,
    button: 'Open the remedial learning report',
  },
  claim: {
    subject: (code) => `Your YOOZ code: ${code}`,
    yourCode: (code) => `Your verification code is ${code}.`,
    enterIt: (organization, minutes) => `Enter it on the sign-up page to connect your personal area at ${organization}. The code is valid for ${minutes} minutes.`,
    sms: (code, minutes) => `Your YOOZ verification code: ${code}. Valid for ${minutes} minutes.`,
  },
  weekly: {
    fewMinutes: 'It takes a few minutes, and you can do it from your phone.',
    button: 'Open the activity',
    newActivity: {
      subject: (activity) => `A new activity is waiting for you: ${activity}`,
      published: (organization, activity) => `${organization} published a new activity: "${activity}".`,
      sms: {
        named: (organization, url) => `A new activity from ${organization} is waiting for you: ${url}`,
        plain: (url) => `A new activity is waiting in your personal area: ${url}`,
      },
    },
    reminder: {
      subject: (activity, when) => `Reminder: "${activity}" is open until ${when}`,
      stillWaiting: (activity, organization) => `The activity "${activity}" from ${organization} is still waiting for you.`,
      until: (when) => `You can do it until ${when}. After that it closes.`,
      sms: {
        named: (organization, url) => `Reminder from ${organization}: an activity is still waiting for you: ${url}`,
        plain: (url) => `Reminder: an activity is still waiting in your personal area: ${url}`,
      },
    },
    failed: {
      subject: (place) => `The weekly activity was not built: ${place}`,
      notBuilt: (place, when) => `The weekly activity of ${place} for ${when} was not built, and the workers did not get an activity this week.`,
      reason: (reason) => `Reason: ${reason}`,
      reasons: {
        no_material: "There was nothing to build from: the unit's knowledge bank has no ready files.",
        no_valid_stations: 'The agent could not build enough valid stations.',
        interrupted: 'The server restarted in the middle of the build.',
      },
      unknownReason: 'The build failed.',
      tried: (attempts) => `We tried ${attempts === 1 ? 'once' : `${attempts} times`}. You can build it again from the schedule.`,
      button: 'Open the schedule',
    },
    missed: {
      subject: (count, place) => `${count === 1 ? '1 worker' : `${count} workers`} did not do the weekly activity: ${place}`,
      closed: (activity, place, when) => `The weekly activity "${activity}" of ${place} closed on ${when}.`,
      didIt: (done, total, count) => `${done} of ${total} workers did it. ${count === 1 ? 'This worker did not:' : 'These workers did not:'}`,
      more: (count) => `And ${count} more.`,
      button: 'Open the activity report',
    },
  },
};
