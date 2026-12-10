import { Resend } from 'resend';
import { EMAIL_FROM, RESEND_API_KEY } from '../config';

export interface EmailMessage {
  to: string[];
  subject: string;
  text: string;
  html?: string;
  fromName?: string;
  attachments?: { filename: string; content: Buffer }[];
}

export interface EmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

export function senderAs(name: string): string {
  const address = /<([^>]+)>/.exec(EMAIL_FROM)?.[1] ?? EMAIL_FROM;
  return `${name} <${address}>`;
}

export function appBaseUrl(): string {
  return (process.env.APP_URL || process.env.SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export async function sendEmail(message: EmailMessage): Promise<EmailResult> {
  const to = message.to.filter(Boolean);
  if (to.length === 0) return { success: false, error: 'no_recipient' };
  if (!RESEND_API_KEY) {
    console.warn(`[email:stub] to=${to.join(',')} subject=${message.subject}\n${message.text}`);
    return { success: true, id: 'stub' };
  }
  try {
    const resend = new Resend(RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: message.fromName ? senderAs(message.fromName) : EMAIL_FROM,
      to,
      subject: message.subject,
      text: message.text,
      ...(message.html && { html: message.html }),
      ...(message.attachments && { attachments: message.attachments }),
    });
    if (error) return { success: false, error: error.message || 'resend_failed' };
    return { success: true, id: data?.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
