const RELOADED_FOR_KEY = 'yooz_reloaded_for';
const RECOVERED_AT_KEY = 'yooz_code_recovered_at';
const RECOVERY_PAUSE_MS = 60000;
const MAIN_SCRIPT = /<script[^>]*\ssrc="(\/assets\/[^"]+\.js)"/;

export function mainScriptOf(html: string): string | null {
  return MAIN_SCRIPT.exec(html)?.[1] ?? null;
}

export function newerScript(running: string | null, published: string | null, alreadyReloadedFor: string | null): string | null {
  if (!running || !published || running === published || published === alreadyReloadedFor) return null;
  return published;
}

export function mayRecover(recoveredAt: number, now: number): boolean {
  return now - recoveredAt > RECOVERY_PAUSE_MS;
}

function runningScript(): string | null {
  return document.querySelector('script[src^="/assets/"]')?.getAttribute('src') ?? null;
}

async function publishedHtml(): Promise<string> {
  const response = await fetch('/', { cache: 'no-store' });
  return response.ok ? response.text() : '';
}

export async function reloadIfOutdated(): Promise<boolean> {
  try {
    const published = mainScriptOf(await publishedHtml());
    const newer = newerScript(runningScript(), published, window.sessionStorage.getItem(RELOADED_FOR_KEY));
    if (!newer) return false;
    window.sessionStorage.setItem(RELOADED_FOR_KEY, newer);
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export async function reloadAfterFailedLoad(): Promise<boolean> {
  try {
    if (!mayRecover(Number(window.sessionStorage.getItem(RECOVERED_AT_KEY) ?? 0), Date.now())) return false;
    if (!mainScriptOf(await publishedHtml())) return false;
    window.sessionStorage.setItem(RECOVERED_AT_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
