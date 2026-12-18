import { emailHtml, type OutgoingMessage } from './learning/messages';

export function claimCodeMessage(input: { language: 'he' | 'en'; code: string; organization: string; validMinutes: number }): OutgoingMessage {
  const { language, code, organization, validMinutes } = input;
  if (language === 'en') {
    const lines = [
      'Hi,',
      `Your verification code is ${code}.`,
      `Enter it on the sign-up page to connect your personal area at ${organization}. The code is valid for ${validMinutes} minutes.`,
      'If you did not ask for it, you can ignore this message.',
    ];
    return {
      subject: `Your YOOZ code: ${code}`,
      text: lines.join('\n\n'),
      sms: `Your YOOZ verification code: ${code}. Valid for ${validMinutes} minutes.`,
      html: emailHtml({ dir: 'ltr', lines }),
      dir: 'ltr',
    };
  }
  const lines = [
    'שלום,',
    `קוד האימות שלך הוא ${code}.`,
    `מקלידים אותו בדף ההרשמה כדי לחבר את האזור האישי שלך ב${organization}. הקוד תקף ל-${validMinutes} דקות.`,
    'אם לא ביקשת, אפשר להתעלם מההודעה.',
  ];
  return {
    subject: `קוד האימות שלך ל-YOOZ: ${code}`,
    text: lines.join('\n\n'),
    sms: `קוד האימות שלך ל-YOOZ: ${code}. תקף ל-${validMinutes} דקות.`,
    html: emailHtml({ dir: 'rtl', lines }),
    dir: 'rtl',
  };
}
