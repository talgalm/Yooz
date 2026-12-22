import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { mainPart, withoutFurniture } from './pageContent';

export interface SiteResponse {
  status: number;
  location?: string;
  contentType: string;
  encoding?: string;
  body: Buffer;
}

export interface ResolvedAddress {
  address: string;
  family: number;
}

export interface SiteReaderOptions {
  resolve?: (hostname: string) => Promise<ResolvedAddress[]>;
  request?: (url: URL, address: ResolvedAddress, maxBytes: number) => Promise<SiteResponse>;
}

const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 12_000;
const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

export function publicUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const url = new URL(raw.trim());
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const blocked = url.protocol !== 'https:'
      || Boolean(url.username || url.password)
      || Boolean(url.port && url.port !== '443')
      || isIP(host) !== 0
      || !url.hostname.includes('.')
      || /\.(localhost|local|internal)$/i.test(url.hostname);
    if (blocked) return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    const reserved = [0, 10, 127].includes(a)
      || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 168 || (b === 0 && [0, 2].includes(c))))
      || (a === 198 && ([18, 19].includes(b) || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113);
    return !reserved;
  }
  if (isIP(address) === 6) {
    const [first, second] = address.split(':').map((part) => Number.parseInt(part, 16));
    return first >= 0x2000 && first < 0x3ffe && first !== 0x2002 && !(first === 0x2001 && [0, 0xdb8].includes(second));
  }
  return false;
}

function requestSite(url: URL, address: ResolvedAddress, maxBytes: number): Promise<SiteResponse> {
  return new Promise((resolve, reject) => {
    const call = request({
      hostname: address.address,
      servername: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Host: url.host,
        Accept: 'text/html,text/plain',
        'Accept-Encoding': 'identity',
        'User-Agent': 'Yooz-Content-Reader/1.0',
      },
    }, (response) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          response.destroy();
          reject(new Error('site_too_large'));
        } else {
          chunks.push(chunk);
        }
      });
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode || 0,
        location: response.headers.location,
        contentType: response.headers['content-type'] || '',
        encoding: response.headers['content-encoding'],
        body: Buffer.concat(chunks),
      }));
    });
    call.on('error', reject);
    call.end();
  });
}

export async function readPublicSite(raw: string, maxBytes: number, options: SiteReaderOptions = {}): Promise<SiteResponse> {
  const resolveHost = options.resolve || ((hostname: string) => lookup(hostname, { all: true, verbatim: true }));
  const fetchSite = options.request || requestSite;
  let url = publicUrl(raw);
  for (let redirect = 0; redirect <= MAX_REDIRECTS && url; redirect += 1) {
    const addresses = await resolveHost(url.hostname);
    if (!addresses.length || addresses.some((address) => !isPublicAddress(address.address))) break;
    const response = await fetchSite(url, addresses[0], maxBytes);
    if (response.body.length > maxBytes || (response.encoding && response.encoding !== 'identity')) break;
    if (REDIRECT_STATUSES.includes(response.status) && response.location) {
      url = publicUrl(new URL(response.location, url).href);
      continue;
    }
    if (response.status >= 200 && response.status < 300) return response;
    break;
  }
  throw new Error('site_unavailable');
}

const NAMED_ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

function decodeEntities(text: string): string {
  return text
    .replace(/&#(x[\da-f]+|\d+);/gi, (_match, code: string) => {
      const value = code[0].toLowerCase() === 'x' ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
      return value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : ' ';
    })
    .replace(/&(nbsp|amp|quot|apos|lt|gt);/g, (_match, name: string) => NAMED_ENTITIES[name] || ' ');
}

export function htmlTitle(html: string): string {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? decodeEntities(match[1]).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
}

const MIN_MAIN_CHARS = 200;

function plainText(html: string): string {
  const withBreaks = html
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)\s*>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(withBreaks)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function readablePart(html: string): string {
  const page = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  const main = mainPart(page);
  const mainHtml = main === null ? '' : withoutFurniture(main);
  if (plainText(mainHtml).replace(/\s/g, '').length >= MIN_MAIN_CHARS) return mainHtml;
  return withoutFurniture(page);
}

export function htmlToText(html: string, maxChars: number): string {
  return plainText(readablePart(html)).slice(0, maxChars);
}

const MIN_BODY_LETTERS = 150;
const SHORT_BODY_LETTERS = 600;
const MIN_BODY_SHARE = 0.2;

function withoutHeadingsAndLinks(html: string): string {
  const open = /<(a|h[1-6])\b[^>]*>/gi;
  const neverClosed = new Set<string>();
  let kept = '';
  let last = 0;
  for (let match = open.exec(html); match; match = open.exec(html)) {
    const name = match[1].toLowerCase();
    if (neverClosed.has(name)) continue;
    const close = new RegExp(`</${name}\\s*>`, 'gi');
    close.lastIndex = open.lastIndex;
    const end = close.exec(html);
    if (!end) {
      neverClosed.add(name);
      continue;
    }
    kept += `${html.slice(last, match.index)}\n`;
    last = end.index + end[0].length;
    open.lastIndex = last;
  }
  return kept + html.slice(last);
}

export interface ReadPage {
  text: string;
  letters: number;
  bodyLetters: number;
}

const letterCount = (text: string): number => text.match(/\p{L}/gu)?.length ?? 0;

export function readPage(html: string, maxChars: number): ReadPage {
  const part = readablePart(html);
  const text = plainText(part);
  return { text: text.slice(0, maxChars), letters: letterCount(text), bodyLetters: letterCount(plainText(withoutHeadingsAndLinks(part))) };
}

export function isHeadingsAndLinks(page: Pick<ReadPage, 'letters' | 'bodyLetters'>): boolean {
  return page.bodyLetters < MIN_BODY_LETTERS || (page.bodyLetters < SHORT_BODY_LETTERS && page.bodyLetters < page.letters * MIN_BODY_SHARE);
}
