const FURNITURE_TAGS = new Set(['nav', 'footer', 'header', 'search', 'button', 'select', 'dialog', 'template', 'iframe']);
const FURNITURE_ROLES = /\brole\s*=\s*["']?(navigation|banner|contentinfo|search|menu|menubar|toolbar)\b/i;
const FURNITURE_CLASSES = new Set(['noprint', 'printfooter', 'catlinks', 'mw-editsection', 'mw-jump-link', 'skip-link', 'sr-only', 'visually-hidden', 'screen-reader-text']);
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const KEPT_FROM_HEADER = /<(h[1-3]|p)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const MAIN_OPEN = /<(main)\b[^>]*>|<([a-z][a-z0-9-]*)\b[^>]*\brole\s*=\s*["']?main\b[^>]*>/i;
const MAX_UNCLOSED = 20;

interface Span {
  innerEnd: number;
  end: number;
}

function elementSpan(html: string, name: string, from: number): Span | null {
  const tag = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
  tag.lastIndex = from;
  let depth = 1;
  for (let match = tag.exec(html); match; match = tag.exec(html)) {
    if (match[0].endsWith('/>')) continue;
    depth += match[1] ? -1 : 1;
    if (depth === 0) return { innerEnd: match.index, end: match.index + match[0].length };
  }
  return null;
}

function isFurniture(name: string, attributes: string): boolean {
  if (FURNITURE_TAGS.has(name) || FURNITURE_ROLES.test(attributes)) return true;
  const classes = /\bclass\s*=\s*["']([^"']*)["']/i.exec(attributes);
  return Boolean(classes && classes[1].toLowerCase().split(/\s+/).some((c) => FURNITURE_CLASSES.has(c)));
}

export function withoutFurniture(html: string): string {
  const open = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
  let kept = '';
  let last = 0;
  let unclosed = 0;
  for (let match = open.exec(html); match && unclosed < MAX_UNCLOSED; match = open.exec(html)) {
    const name = match[1].toLowerCase();
    if (VOID_TAGS.has(name) || match[0].endsWith('/>') || !isFurniture(name, match[2])) continue;
    const start = match.index + match[0].length;
    const span = elementSpan(html, name, start);
    if (!span) {
      unclosed += 1;
      continue;
    }
    const inner = name === 'header' ? withoutFurniture(html.slice(start, span.innerEnd)).match(KEPT_FROM_HEADER)?.join('\n') ?? '' : '';
    kept += `${html.slice(last, match.index)}\n${inner}\n`;
    last = span.end;
    open.lastIndex = span.end;
  }
  return kept + html.slice(last);
}

export function mainPart(html: string): string | null {
  const open = MAIN_OPEN.exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const span = elementSpan(html, (open[1] ?? open[2]).toLowerCase(), start);
  return span && html.slice(start, span.innerEnd);
}
