const GSM_BASIC = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXTENDED = '^{}\\[~]|€';
const GSM_SINGLE = 160;
const GSM_PART = 153;
const UNICODE_SINGLE = 70;
const UNICODE_PART = 67;

function gsmLength(text: string): number | null {
  let length = 0;
  for (const char of text) {
    if (GSM_BASIC.includes(char)) length += 1;
    else if (GSM_EXTENDED.includes(char)) length += 2;
    else return null;
  }
  return length;
}

export function smsUnits(text: string): number {
  const gsm = gsmLength(text);
  if (gsm !== null) return gsm <= GSM_SINGLE ? 1 : Math.ceil(gsm / GSM_PART);
  return text.length <= UNICODE_SINGLE ? 1 : Math.ceil(text.length / UNICODE_PART);
}

export function firstInOneUnit(candidates: string[]): string {
  return candidates.find((text) => smsUnits(text) === 1) ?? candidates[candidates.length - 1];
}
