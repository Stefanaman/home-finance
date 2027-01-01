// The shared documents folder in Google Drive. The app may look at files and add new ones.
// Google only lets it change or delete files that it added itself.
import { auth, store, AuthError } from './store.js';
import { demoDrive } from './drive-demo.js';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const SHORTCUT = 'application/vnd.google-apps.shortcut';
const ALL = 'supportsAllDrives=true';
const FIELDS = 'id,name,mimeType,parents,createdTime,webViewLink,thumbnailLink';

async function call(url, opts = {}) {
  const token = auth.token();
  if (!token) throw new AuthError('Signed out');
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.ok) return res;
  if (res.status === 401) { auth.expire(); throw new AuthError('Sign-in expired'); }
  const err = ((await res.json().catch(() => ({}))).error) || {};
  const why = [...(err.errors || []), ...(err.details || [])].map((d) => d.reason).join(' ');
  const off = /accessNotConfigured|SERVICE_DISABLED/.test(why), scope = /insufficientPermissions|SCOPE_INSUFFICIENT/i.test(why);
  const e = new Error(off ? 'The Google Drive API is not switched on for this app yet. See SETUP.md, step 5.'
    : scope ? 'The app is not allowed to use your Drive yet. Connect Google Drive again and tick every box.'
      : res.status === 404 ? 'Google Drive could not find that, or this account cannot open it.'
        : err.message || `Google Drive error ${res.status}`);
  e.status = res.status; e.reason = why;
  throw e;
}
const json = async (...a) => (await call(...a)).json();
const quote = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const web = (u) => (/^https:\/\//.test(u || '') ? u : '');
const tidy = (f) => ({ id: f.id, name: f.name, mime: f.mimeType, link: web(f.webViewLink), thumb: web(f.thumbnailLink), created: f.createdTime || '' });

async function list(q) {
  const out = [];
  let page = '';
  do {
    const r = await json(`${API}?q=${encodeURIComponent(q)}&pageSize=1000&fields=${encodeURIComponent(`nextPageToken,files(${FIELDS})`)}&${ALL}&includeItemsFromAllDrives=true${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
    out.push(...(r.files || [])); page = r.nextPageToken;
  } while (page);
  return out;
}

const googleDrive = {
  async folder(id) {
    const f = await json(`${API}/${encodeURIComponent(id)}?fields=id,name,mimeType&${ALL}`);
    if (f.mimeType !== FOLDER) throw new Error('That link is for a file, not a folder.');
    return { id: f.id, name: f.name };
  },
  async searchFolders(name) {
    return (await list(`mimeType='${FOLDER}' and trashed=false and name contains ${quote(name)}`)).slice(0, 20).map((f) => ({ id: f.id, name: f.name }));
  },

  // Every file under the folder. Files in deeper folders count towards the top-level folder they sit in.
  async tree(rootId) {
    const root = await this.folder(rootId);
    const topOf = new Map([[rootId, rootId]]), folders = [], files = [];
    let level = [rootId];
    while (level.length) {
      const next = [];
      for (let i = 0; i < level.length; i += 20) {
        const items = await list(`trashed=false and (${level.slice(i, i + 20).map((id) => `${quote(id)} in parents`).join(' or ')})`);
        for (const f of items) {
          const parent = (f.parents || []).find((p) => topOf.has(p));
          if (!parent || f.mimeType === SHORTCUT || topOf.has(f.id)) continue;
          if (f.mimeType === FOLDER) {
            topOf.set(f.id, parent === rootId ? f.id : topOf.get(parent)); next.push(f.id);
            if (parent === rootId) folders.push({ id: f.id, name: f.name });
          } else files.push({ ...tidy(f), folder: topOf.get(parent) });
        }
      }
      level = next;
    }
    folders.sort((a, b) => a.name.localeCompare(b.name));
    if (files.some((f) => f.folder === rootId) || !folders.length) folders.push({ id: rootId, name: folders.length ? 'Other files' : root.name });
    return { root, folders, files };
  },

  async blob(id) { return (await call(`${API}/${encodeURIComponent(id)}?alt=media&${ALL}`)).blob(); },

  // Starts a resumable upload, which has no size limit, then sends the file in one go.
  async upload(folderId, file, name) {
    const type = file.type || 'application/octet-stream';
    const start = await call(`${UPLOAD}?uploadType=resumable&fields=${encodeURIComponent(FIELDS)}&${ALL}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type },
      body: JSON.stringify({ name, parents: [folderId], mimeType: type }),
    }).catch((e) => { throw e.status === 403 || e.status === 404 ? Object.assign(new Error('Google did not let the app save into this folder.'), { status: e.status, reason: e.reason, save: true }) : e; });
    const to = start.headers.get('Location');
    if (!to) throw new Error('Google did not accept the upload. Try again.');
    const f = await json(to, { method: 'PUT', headers: { 'Content-Type': type }, body: file });
    return { ...tidy(f), folder: folderId };
  },

  // Adds a tiny file and deletes it again, to find out whether new scans can be saved there.
  async checkSave(folderId) {
    const f = await this.upload(folderId, new Blob(['Home finance checked that it can save here. You can delete this file.'], { type: 'text/plain' }), 'Home finance check.txt');
    await call(`${API}/${encodeURIComponent(f.id)}?${ALL}`, { method: 'DELETE' }).catch(() => {});
  },
};

export const drive = new Proxy({}, { get: (_, k) => (...a) => { const d = store.demo ? demoDrive : googleDrive; return d[k](...a); } });
