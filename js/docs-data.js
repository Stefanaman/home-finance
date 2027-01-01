// The rules behind the Documents section: no screen or network code, so it can be tested on its own.
//
// Documents tab: one row per document (a passport, one month's bill).
// Scans tab: one row per file, pointing at a file in Drive. A better photo of the same page gets the next version.
// A renewal or the next bill is a new document with the same folder, name and person: the newest shows first.

const RENEW = 'Add renewal';
// What a folder asks for, chosen from words in its name. These words are generic on purpose: this repository is public.
const KINDS = [
  [/passport/, { icon: 'book', date: 'Issued', end: 'Expires', number: true, next: RENEW, sides: ['Photo page'] }],
  [/\btv\b/, { icon: 'bill', date: 'Date', end: 'Ends', provider: 'Company', ref: 'Licence number', amount: true, link: true, next: RENEW }],
  [/licen[cs]e/, { icon: 'id', date: 'Issued', end: 'Expires', number: true, next: RENEW, sides: ['Front', 'Back'] }],
  [/insurance|polic(y|ies)/, { icon: 'shield', date: 'Starts', end: 'Renews', provider: 'Insurer', ref: 'Policy number', amount: true, link: true, next: RENEW }],
  [/certificat|marriage|birth|degree|qualification/, { icon: 'cert', date: 'Date', ref: 'Certificate number', next: 'Add another' }],
  [/bank|statement/, { icon: 'bank', date: 'Statement date', provider: 'Bank', next: 'Add next statement' }],
  [/receipt|warrant|guarantee/, { icon: 'box', date: 'Bought', end: 'Warranty ends', provider: 'Shop', amount: true, next: 'Add another' }],
  [/payslip|salary|p60|pension/, { icon: 'bill', date: 'Date', provider: 'From', ref: 'Reference', amount: true, next: 'Add the next one' }],
  [/\btax\b|bill|energy|electric|\bgas\b|water|broadband|internet|phone|mobile|utilit/, { icon: 'bill', date: 'Bill date', provider: 'Supplier', ref: 'Account number', amount: true, link: true, next: 'Add next bill' }],
  [/\b(car|cars|vehicle|mot|v5c?)\b/, { icon: 'car', date: 'Date', end: 'Due or ends', provider: 'Company', ref: 'Registration or reference', amount: true, link: true, next: 'Add the next one' }],
  [/mortgage|tenancy|\brent|house|home|deeds/, { icon: 'house', date: 'Date', end: 'Ends', provider: 'Company', ref: 'Reference', amount: true, link: true, next: 'Add another' }],
  [/\bold\b|archive/, { icon: 'old', date: 'Date', next: 'Add another' }],
];
const OTHER = { icon: 'folder', date: 'Date', end: 'Ends', provider: 'Company', ref: 'Reference', amount: true, link: true, next: 'Add another' };

export function kindOf(folderName) {
  const name = String(folderName || '').toLowerCase();
  const kind = (KINDS.find(([re]) => re.test(name)) || [0, OTHER])[1];
  if (kind.icon === 'shield') return { ...kind, icon: /car|motor|vehicle/.test(name) ? 'car' : /home|house|content|building/.test(name) ? 'house' : 'shield' };
  return kind;
}

const byNew = (a, b) => String(b.issued || '').localeCompare(String(a.issued || '')) || String(b.id).localeCompare(String(a.id));
export const seriesKey = (d) => [d.folder, String(d.title).trim().toLowerCase(), d.people].join('|');
export const newestFirst = (docs) => [...docs].sort(byNew);
export const seriesOf = (doc, docs) => newestFirst(docs.filter((d) => seriesKey(d) === seriesKey(doc)));

// The newest document of each series, in name order.
export function latestOf(docs) {
  const seen = new Map();
  for (const d of newestFirst(docs)) if (!seen.has(seriesKey(d))) seen.set(seriesKey(d), d);
  return [...seen.values()].sort((a, b) => String(a.title).localeCompare(String(b.title)) || String(a.people).localeCompare(String(b.people)));
}

// A document's pages, each in its highest version, and the scans those replaced.
export function scansOf(doc, scans) {
  const mine = scans.filter((s) => String(s.document) === String(doc.id)).sort((a, b) => (a.page - b.page) || (b.version - a.version));
  const current = [], older = [];
  for (const s of mine) (current.some((c) => Number(c.page) === Number(s.page)) ? older : current).push(s);
  return { current, older };
}

// Files in the Drive folder that no document uses yet.
export function unfiledOf(files, scans, docs) {
  const known = new Set(docs.map((d) => String(d.id)));
  const used = new Set(scans.filter((s) => known.has(String(s.document))).map((s) => s.fileId));
  return files.filter((f) => !used.has(f.id)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''; };

// A starting point for the form from an existing file's name. British order for dates that don't start with the year.
export function guessFromName(name) {
  let text = String(name).replace(/\.[a-z0-9]{2,5}$/i, ''), issued = '';
  const take = (re, f) => { if (!issued) text = text.replace(re, (all, ...g) => { issued = issued || f(g); return issued ? ' ' : all; }); };
  take(/(?<!\d)((?:19|20)\d\d)[-_. ]?(\d\d)[-_. ]?(\d\d)(?!\d)/, ([y, m, d]) => real(+y, +m, +d));
  take(/(?<!\d)(\d{1,2})[-_. ](\d{1,2})[-_. ]((?:19|20)\d\d)(?!\d)/, ([d, m, y]) => real(+y, +m, +d));
  const title = text.replace(/[_\s]+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '');
  return { title: /^(img|scan|image|photo|pxl|dsc|document|doc)?[\s-]*\d*$/i.test(title) ? '' : title, issued };
}

// A readable file name. The app never reads details back from it: those live in the Sheet.
export function scanFileName(doc, label, version, original) {
  const ext = (/\.([a-z0-9]{2,5})$/i.exec(original || '') || [0, 'jpg'])[1].toLowerCase();
  const parts = [doc.people === 'Both' ? 'Joint' : doc.people, doc.title, doc.issued, doc.expires, label, 'v' + version];
  return parts.filter(Boolean).map((p) => String(p).replace(/[\\/:*?"<>|_\u0000-\u001f]+/g, ' ').trim()).join('_') + '.' + ext;
}

export function folderIdFrom(text) {
  const t = String(text).trim();
  const m = /\/folders\/([\w-]{10,})/.exec(t) || /[?&]id=([\w-]{10,})/.exec(t) || /^([\w-]{25,})$/.exec(t);
  return m ? m[1] : '';
}

export function parseCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  const t = String(text).replace(/^\uFEFF/, '');
  const first = t.split(/\r?\n/, 1)[0];
  const sep = first.includes(',') ? ',' : first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell.replace(/\r$/, ''));
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export const fileKind = (f) => {
  const mime = f.mime || '', name = f.name || '';
  if (mime === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
  if (mime === 'text/csv' || /\.csv$/i.test(name)) return 'csv';
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name)) return 'image';
  return 'other';
};
