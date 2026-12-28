export const texts = {
  he: {
    choose: 'בחרו שאלה',
    left: (questions: number) => (questions === 1 ? 'נשארה אחת' : `נשארו ${questions}`),
    allAsked: 'שאלתם את כל השאלות',
    questions: 'שאלות שאפשר לשאול',
  },
  en: {
    choose: 'Choose a question',
    left: (questions: number) => `${questions} left`,
    allAsked: 'You asked every question',
    questions: 'Questions you can ask',
  },
};
