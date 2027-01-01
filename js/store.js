// Data layer: a Google Sheet (one tab per list) reached with the signed-in user's Google token.
// A demo mode keeps the same data in this browser only, so the app can be tried without Google.

import { CONFIG } from './config.js';

export const TABS = {
  Settings: ['key', 'value'],
  Bills: ['id', 'name', 'supplier', 'owner', 'amount', 'frequency', 'dueDay', 'dueMonth', 'split', 'imogenFixed', 'space', 'notes', 'endDate', 'website', 'logo'],
  Outgoings: ['id', 'person', 'name', 'amount', 'notes', 'endDate'],
  Spaces: ['id', 'person', 'name', 'cost', 'topUp', 'notes'],
  Addresses: ['id', 'people', 'dateIn', 'dateOut', 'street', 'town', 'county', 'postcode', 'notes'],
  Checklist: ['id', 'people', 'company', 'changed', 'notes'],
  Numbers: ['id', 'person', 'label', 'value', 'notes'],
  Documents: ['id', 'folder', 'title', 'people', 'provider', 'reference', 'numberId', 'amount', 'issued', 'expires', 'link', 'notes'],
  Scans: ['id', 'document', 'page', 'label', 'version', 'fileId', 'fileName', 'mime', 'added'],
};

// Which key in the app's data object each tab fills.
export const KEY = { Bills: 'bills', Outgoings: 'outgoings', Spaces: 'spaces', Addresses: 'addresses', Checklist: 'checklist', Numbers: 'numbers', Documents: 'documents', Scans: 'scans' };

export const DEFAULT_SETTINGS = {
  incomeStefan: '', incomeImogen: '', payDayStefan: 28, payDayImogen: 28,
  ratioOverride: '', sharedSpace: '', billRound: 5, soRound: 10, spaceRound: 5, ratioRound: 10, calcAmount: '',
};

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const LS = {
  token: 'hf-token', sheet: 'hf-sheet', cache: 'hf-cache', demo: 'hf-demo', demoOn: 'hf-demo-on', drive: 'hf-drive',
};

/* ---------------- Auth (Google Identity Services token flow) ---------------- */

const SHEETS = 'https://www.googleapis.com/auth/spreadsheets';
// See every file in Drive, and add new ones. Google only lets the app change files it added itself.
const DRIVE = ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/drive.file'];
let pending = null;

export const auth = {
  signingIn: () => !!pending,
  configured: () => !!CONFIG.clientId && !CONFIG.clientId.startsWith('PASTE'),
  token() {
    try {
      const t = JSON.parse(localStorage.getItem(LS.token) || 'null');
      return t && t.exp > Date.now() + 60_000 ? t.value : null;
    } catch { return null; }
  },
  // Whether the current sign-in includes Drive. Google lets people untick it, so the answer comes from Google's reply.
  hasDrive() {
    try { const s = JSON.parse(localStorage.getItem(LS.token)).scope.split(' '); return !!auth.token() && DRIVE.every((d) => s.includes(d)); } catch { return false; }
  },
  async ready() {
    for (let i = 0; i < 100 && !(window.google && google.accounts && google.accounts.oauth2); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!(window.google && google.accounts)) throw new Error('Google sign-in could not load. Check your connection.');
  },
  client() {
    return google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.clientId,
      // Drive is only asked for once someone has chosen to connect it on this device.
      scope: [SHEETS, ...(localStorage.getItem(LS.drive) ? DRIVE : [])].join(' '),
      callback: (resp) => {
        const p = pending; pending = null;
        if (resp.error) return p && p.reject(new Error(resp.error_description || resp.error));
        localStorage.setItem(LS.token, JSON.stringify({ value: resp.access_token, exp: Date.now() + (resp.expires_in - 30) * 1000, scope: resp.scope || '' }));
        p && p.resolve(resp.access_token);
      },
      error_callback: (err) => { const p = pending; pending = null; p && p.reject(new Error(err.message || err.type || 'Sign-in was closed')); },
    });
  },
  // Must be called from a tap, because it opens Google's sign-in pop-up.
  async signIn(prompt = '') {
    await auth.ready();
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      auth.client().requestAccessToken({ prompt });
    });
  },
  async connectDrive() {
    localStorage.setItem(LS.drive, '1');
    try { await auth.signIn(''); } catch (e) { localStorage.removeItem(LS.drive); throw e; }
    if (!auth.hasDrive()) { localStorage.removeItem(LS.drive); throw new Error('Google did not give access to Drive. Try again and tick both Drive boxes.'); }
  },
  signOut() {
    const t = auth.token();
    if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, () => {});
    localStorage.removeItem(LS.token); localStorage.removeItem(LS.drive);
  },
  expire() { localStorage.removeItem(LS.token); },
};

export class AuthError extends Error {}

/* ---------------- Sheets API ---------------- */

const API = 'https://sheets.googleapis.com/v4/spreadsheets';

async function gapi(path, opts = {}) {
  const token = auth.token();
  if (!token) throw new AuthError('Signed out');
  const res = await fetch(API + path, {
    ...opts,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (res.status === 401) { auth.expire(); throw new AuthError('Sign-in expired'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body.error && body.error.message ? body.error.message : `Google Sheets error ${res.status}`;
    const e = new Error(res.status === 404 ? 'That sheet was not found, or this Google account cannot open it.' : res.status === 403 ? 'This Google account does not have access to the data sheet. Ask the owner to share it with you.' : msg);
    e.status = res.status; throw e;
  }
  return body;
}

const enc = encodeURIComponent;

function rowsToObjects(values, cols) {
  const [header, ...rows] = values || [];
  const h = header && header.length ? header.map(String) : cols;
  return rows.filter((r) => r.some((c) => c !== '' && c !== null && c !== undefined)).map((r) => {
    const o = {};
    h.forEach((k, i) => { o[k] = r[i] === undefined ? '' : r[i]; });
    return o;
  });
}

// Columns this version does not know (added by hand, or by a newer version) are kept after the known ones.
function objectsToRows(objs, known) {
  const cols = [...known, ...new Set(objs.flatMap(Object.keys).filter((k) => k && !known.includes(k)))];
  return [cols, ...objs.map((o) => cols.map((c) => (o[c] === undefined || o[c] === null ? '' : o[c])))];
}

function settingsFromRows(rows) {
  const s = { ...DEFAULT_SETTINGS };
  rows.forEach((r) => { if (r.key) s[r.key] = r.value; });
  return s;
}

const sheetBackend = {
  name: 'sheet',
  id: () => localStorage.getItem(LS.sheet),
  setId: (id) => localStorage.setItem(LS.sheet, id),
  clearId: () => localStorage.removeItem(LS.sheet),

  async ensureTabs(id) {
    const meta = await gapi(`/${id}?fields=sheets.properties.title`);
    const have = new Set((meta.sheets || []).map((s) => s.properties.title));
    const missing = Object.keys(TABS).filter((t) => !have.has(t));
    if (missing.length) {
      await gapi(`/${id}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title } } })) }) });
      await gapi(`/${id}/values:batchUpdate`, {
        method: 'POST',
        body: JSON.stringify({ valueInputOption: 'RAW', data: missing.map((t) => ({ range: `${t}!A1`, values: [TABS[t]] })) }),
      });
    }
  },

  async load() {
    const id = this.id();
    await this.ensureTabs(id);
    const q = Object.keys(TABS).map((t) => 'ranges=' + enc(`${t}!A1:Z`)).join('&');
    const res = await gapi(`/${id}/values:batchGet?${q}&valueRenderOption=UNFORMATTED_VALUE`);
    const data = {};
    const fixes = [];
    Object.keys(TABS).forEach((t, i) => {
      const objs = rowsToObjects(res.valueRanges[i].values, TABS[t]);
      if (t === 'Settings') { data.settings = settingsFromRows(objs); return; }
      // Rows pasted straight into the Sheet have no id yet: give them one so the app can edit them.
      if (objs.some((o) => !o.id)) { objs.forEach((o) => { if (!o.id) o.id = newId(); }); fixes.push([t, objs]); }
      data[KEY[t]] = objs;
    });
    for (const [t, objs] of fixes) await this.writeTab(t, objs);
    await this.addMissingHeadings(id, res.valueRanges, fixes.map(([t]) => t)).catch((e) => { if (e instanceof AuthError) throw e; console.warn(e); });
    return data;
  },

  // Sheets made by an earlier version lack the newer columns: add their headings on the right, leaving every row alone.
  async addMissingHeadings(id, ranges, alreadyWritten) {
    const data = Object.keys(TABS).flatMap((t, i) => {
      const header = ((ranges[i].values || [])[0] || []).map(String);
      const missing = TABS[t].filter((c) => !header.includes(c));
      if (!header.length || !missing.length || alreadyWritten.includes(t)) return [];
      return [{ range: `${t}!A1`, values: [[...header, ...missing]] }];
    });
    if (data.length) await gapi(`/${id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
  },

  async readTab(tab) {
    const res = await gapi(`/${this.id()}/values/${enc(tab + '!A1:Z')}?valueRenderOption=UNFORMATTED_VALUE`);
    return rowsToObjects(res.values, TABS[tab]);
  },

  async writeTab(tab, objs) {
    const id = this.id();
    await gapi(`/${id}/values/${enc(tab + '!A2:Z')}:clear`, { method: 'POST', body: '{}' });
    await gapi(`/${id}/values/${enc(tab + '!A1')}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: objectsToRows(objs, TABS[tab]) }) });
  },

  async create(title, seed) {
    const sheet = await gapi('', {
      method: 'POST',
      body: JSON.stringify({ properties: { title }, sheets: Object.keys(TABS).map((t) => ({ properties: { title: t, gridProperties: { frozenRowCount: 1 } } })) }),
    });
    const id = sheet.spreadsheetId;
    const d = seed || { settings: DEFAULT_SETTINGS };
    const data = Object.keys(TABS).map((t) => ({
      range: `${t}!A1`,
      values: t === 'Settings'
        ? objectsToRows(Object.entries(d.settings).map(([key, value]) => ({ key, value })), TABS.Settings)
        : objectsToRows(d[KEY[t]] || [], TABS[t]),
    }));
    await gapi(`/${id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
    this.setId(id);
    return id;
  },
};

const demoBackend = {
  name: 'demo',
  read() { try { return JSON.parse(localStorage.getItem(LS.demo)) || null; } catch { return null; } },
  async load() { return this.read() || { settings: { ...DEFAULT_SETTINGS } }; },
  async readTab(tab) {
    const d = await this.load();
    return tab === 'Settings' ? Object.entries(d.settings).map(([key, value]) => ({ key, value })) : d[KEY[tab]] || [];
  },
  async writeTab(tab, objs) {
    const d = await this.load();
    if (tab === 'Settings') d.settings = settingsFromRows(objs); else d[KEY[tab]] = objs;
    localStorage.setItem(LS.demo, JSON.stringify(d));
  },
  seed(data) { localStorage.setItem(LS.demo, JSON.stringify(data)); },
};

/* ---------------- Public store ---------------- */

export const store = {
  demo: localStorage.getItem(LS.demoOn) === '1',
  get backend() { return this.demo ? demoBackend : sheetBackend; },
  sheet: sheetBackend,
  demoBackend,
  setDemo(on) { this.demo = on; if (on) localStorage.setItem(LS.demoOn, '1'); else localStorage.removeItem(LS.demoOn); },

  // Last loaded data, kept on this device so the app opens instantly. ID numbers and documents are never cached.
  cached() { try { return JSON.parse(localStorage.getItem(LS.cache)) || null; } catch { return null; } },
  saveCache(data) {
    if (this.demo) return;
    const { numbers, documents, scans, ...rest } = data;
    localStorage.setItem(LS.cache, JSON.stringify(rest));
  },
  clearCache() { localStorage.removeItem(LS.cache); },

  load() { return this.backend.load(); },

  // Re-reads the tab first so a change made on the other phone is not lost, then applies the edit.
  async upsert(tab, item) {
    const rows = await this.backend.readTab(tab);
    if (!item.id) item.id = newId();
    const i = rows.findIndex((r) => String(r.id) === String(item.id));
    if (i >= 0) rows[i] = { ...rows[i], ...item }; else rows.push(item);
    await this.backend.writeTab(tab, rows);
    return rows;
  },
  async addRows(tab, items) {
    const rows = [...await this.backend.readTab(tab), ...items];
    await this.backend.writeTab(tab, rows);
    return rows;
  },
  async removeWhere(tab, match) { await this.backend.writeTab(tab, (await this.backend.readTab(tab)).filter((r) => !match(r))); },
  async remove(tab, id) {
    const rows = (await this.backend.readTab(tab)).filter((r) => String(r.id) !== String(id));
    await this.backend.writeTab(tab, rows);
    return rows;
  },
  async replaceAll(tab, rows) { await this.backend.writeTab(tab, rows); return rows; },
  async saveSettings(patch) {
    const rows = await this.backend.readTab('Settings');
    const s = settingsFromRows(rows);
    Object.assign(s, patch);
    const out = Object.entries(s).map(([key, value]) => ({ key, value }));
    await this.backend.writeTab('Settings', out);
    return s;
  },
};
