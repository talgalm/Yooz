const UTF8_LABELS = ['utf-8', 'utf8', 'unicode-1-1-utf-8'];
const LEGACY_HEBREW = 'windows-1255';
const SNIFF_BYTES = 4096;
const BROKEN_CHAR = /�/g;
const MAX_BROKEN_SHARE = 0.01;

function bomLabel(bytes: Buffer): string | null {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  return null;
}

export function charsetOf(contentType: string | undefined): string | null {
  return /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType ?? '')?.[1].toLowerCase() ?? null;
}

export function metaCharset(bytes: Buffer): string | null {
  const head = bytes.subarray(0, SNIFF_BYTES).toString('latin1');
  return /<meta\b[^>]*\bcharset\s*=\s*["']?([\w.:-]+)/i.exec(head)?.[1].toLowerCase() ?? null;
}

function decoderFor(label: string): TextDecoder | null {
  try {
    return new TextDecoder(label);
  } catch {
    return null;
  }
}

function utf8OrLegacyHebrew(bytes: Buffer): string {
  const text = new TextDecoder('utf-8').decode(bytes);
  const broken = text.match(BROKEN_CHAR)?.length ?? 0;
  return broken > text.length * MAX_BROKEN_SHARE ? new TextDecoder(LEGACY_HEBREW).decode(bytes) : text;
}

export function decodeText(bytes: Buffer, options: { contentType?: string; html?: boolean } = {}): string {
  const bom = bomLabel(bytes);
  if (bom) return new TextDecoder(bom).decode(bytes);
  const declared = charsetOf(options.contentType) ?? (options.html ? metaCharset(bytes) : null);
  const decoder = declared && !UTF8_LABELS.includes(declared) ? decoderFor(declared) : null;
  return decoder ? decoder.decode(bytes) : utf8OrLegacyHebrew(bytes);
}
