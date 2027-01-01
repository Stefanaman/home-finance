// Loads a newly published version as soon as the app is opened or brought back to the front.
import { CONFIG } from './config.js';

const TRIED = 'hf-updated-to';
let waiting = false;

async function publishedVersion() {
  const res = await fetch('js/config.js', { cache: 'no-store' });
  const m = res.ok && /appVersion:\s*'([^']+)'/.exec(await res.text());
  return m ? m[1] : '';
}

// inUse() says whether a reload now would interrupt something; the reload waits until it does not.
export async function checkForUpdate(inUse) {
  if (waiting) return;
  waiting = true;
  try {
    const version = await publishedVersion();
    // Only one try per version, so a file that is slow to arrive can never cause a reload loop.
    if (!version || version === CONFIG.appVersion || sessionStorage.getItem(TRIED) === version) return;
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin));
    await Promise.all([...new Set(files)].map((u) => fetch(u, { cache: 'reload' })));
    while (inUse()) await new Promise((r) => setTimeout(r, 500));
    sessionStorage.setItem(TRIED, version);
    location.reload();
  } catch { /* offline: try again next time the app is opened */ } finally { waiting = false; }
}

// True once, straight after an update.
export function justUpdated() {
  if (sessionStorage.getItem(TRIED) !== CONFIG.appVersion || sessionStorage.getItem(TRIED + '-told') === CONFIG.appVersion) return false;
  sessionStorage.setItem(TRIED + '-told', CONFIG.appVersion);
  return true;
}
