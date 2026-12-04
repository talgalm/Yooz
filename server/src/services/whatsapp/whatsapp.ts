import { IS_PRODUCTION, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE, WHATSAPP_TEMPLATE_LANG, WHATSAPP_TOKEN } from '../../config';

export interface WhatsAppResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

const GRAPH_URL = 'https://graph.facebook.com/v21.0';
const MAX_PARAM_LENGTH = 1000;

export function whatsAppNumber(phone: string): string | null {
  const compact = phone.replace(/[^\d+]/g, '');
  let digits = compact.replace(/\+/g, '');
  if (compact.startsWith('00')) digits = compact.slice(2);
  else if (!compact.startsWith('+') && compact.startsWith('0')) digits = `972${compact.slice(1)}`;
  return /^\d{9,15}$/.test(digits) ? digits : null;
}

export function templateText(text: string): string {
  return text.replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, MAX_PARAM_LENGTH);
}

export function whatsAppPayload(to: string, text: string, template = WHATSAPP_TEMPLATE, language = WHATSAPP_TEMPLATE_LANG) {
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: language },
      components: [{ type: 'body', parameters: [{ type: 'text', text: templateText(text) }] }],
    },
  };
}

export function whatsAppConfigured(): boolean {
  return Boolean(WHATSAPP_TOKEN && WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendWhatsApp(phone: string, text: string): Promise<WhatsAppResult> {
  const to = whatsAppNumber(phone);
  if (!to) return { success: false, error: 'invalid_phone' };
  if (!whatsAppConfigured()) {
    if (IS_PRODUCTION) return { success: false, error: 'whatsapp_not_configured' };
    const messageId = `stub_${Date.now()}`;
    console.log(`[WhatsApp stub] To: ${to} | ${templateText(text)} | ${messageId}`);
    return { success: true, messageId };
  }
  try {
    const response = await fetch(`${GRAPH_URL}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(whatsAppPayload(to, text)),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await response.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { message?: string } };
    if (!response.ok) return { success: false, error: body.error?.message ?? `http_${response.status}` };
    return { success: true, messageId: body.messages?.[0]?.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
