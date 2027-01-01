// A pretend Drive folder for demo mode and tests. Every document here is made up.
import { newId } from './store.js';

const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const svg = (w, h, body) => new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="sans-serif">${body}<text x="${w / 2}" y="${h / 2}" font-size="${w / 7}" font-weight="700" fill="#b3261e" opacity=".22" text-anchor="middle" transform="rotate(-20 ${w / 2} ${h / 2})">EXAMPLE</text></svg>`], { type: 'image/svg+xml' });
const bars = (X, y, n, w, gap) => Array.from({ length: n }, (_, i) => `<rect x="${X}" y="${y + i * gap}" width="${w * [1, 0.9, 0.96, 0.7][i % 4]}" height="9" rx="4" fill="#b9c2bf"/>`).join('');
const card = (title, who, tint) => svg(860, 540, `<rect width="860" height="540" rx="34" fill="${tint}"/><text x="40" y="70" font-size="38" font-weight="700" fill="#33413d">${x(title)}</text>` +
  (who ? `<rect x="40" y="120" width="230" height="300" fill="#cfd8dc"/><circle cx="155" cy="240" r="55" fill="#90a4ae"/><path d="M68 420c0-115 174-115 174 0z" fill="#90a4ae"/><text x="310" y="170" font-size="34" fill="#33413d">${x(who)}</text>${bars(310, 215, 6, 460, 42)}` : bars(40, 130, 9, 760, 38)));
const paper = (title, sub) => svg(700, 990, `<rect width="700" height="990" fill="#fff"/><text x="60" y="100" font-size="36" font-weight="700" fill="#1f5f5b">${x(title)}</text><text x="60" y="140" font-size="22" fill="#66706d">${x(sub)}</text>${bars(60, 220, 20, 580, 34)}`);

// A small but genuine PDF, so the demo uses the same PDF viewer as the real app.
function pdf(...pages) {
  const esc = (s) => s.replace(/[\\()]/g, '\\$&');
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}]>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'];
  pages.forEach((lines, i) => {
    const s = lines.map((l, n) => `BT /F1 ${n ? 14 : 26} Tf 60 ${770 - n * 34 - (n ? 20 : 0)} Td (${esc(l)}) Tj ET`).join('\n');
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + i * 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const start = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return new Blob([Uint8Array.from(out, (c) => c.charCodeAt(0))], { type: 'application/pdf' }); // one byte a letter, as the offsets assume
}
const statement = (ago) => new Blob([['Date,Description,Amount', `${day(-ago)},Salary,2000.00`, `${day(-ago - 2)},Rent,-1200.00`, `${day(-ago - 5)},Energy Co,-112.40`, `${day(-ago - 9)},"Coffee, cake",-7.80`].join('\n')], { type: 'text/csv' });

const folders = ['Passports', 'Driving licences', 'Certificates', 'Insurance', 'Bills', 'Statements', 'Receipts'].map((name) => ({ id: 'demo-' + name.toLowerCase().replace(/\W/g, ''), name }));
const at = (name) => folders.find((f) => f.name.startsWith(name)).id;
const files = [], blobs = new Map(), documents = [], scans = [];
function put(folder, name, make) {
  const f = { id: 'file-' + (files.length + 1), name, folder, link: '', thumb: '', created: day(0) };
  f.mime = /pdf$/.test(name) ? 'application/pdf' : /csv$/.test(name) ? 'text/csv' : 'image/svg+xml';
  files.push(f); blobs.set(f.id, make);
  return f;
}
function doc(folder, o, ...pages) {
  const d = { id: 'demo-doc-' + String(documents.length + 1).padStart(2, '0'), folder, people: 'Both', ...o };
  documents.push(d);
  pages.forEach(([label, name, make, page, version = 1], i) => {
    const f = put(folder, name, make);
    scans.push({ id: 'demo-scan-' + (scans.length + 1), document: d.id, page: page || i + 1, label, version, fileId: f.id, fileName: name, mime: f.mime, added: day(0) });
  });
}
doc(at('Pass'), { title: 'Passport', people: 'Stefan', issued: day(-2100), expires: day(1550) }, ['Photo page', 'passport-s.svg', () => card('Passport', 'Stefan Example', '#e7dfd2')]);
doc(at('Pass'), { title: 'Passport', people: 'Imogen', issued: day(-3590), expires: day(62) }, ['Photo page', 'passport-i.svg', () => card('Passport', 'Imogen Example', '#e7dfd2')]);
doc(at('Driv'), { title: 'Driving licence', people: 'Stefan', issued: day(-900), expires: day(2750) },
  ['Front', 'licence-front.svg', () => card('Driving licence', 'Stefan Example', '#f3d9e0'), 1, 2], ['Back', 'licence-back.svg', () => card('Driving licence', '', '#f3e4e8'), 2], ['Front', 'licence-blurred.svg', () => card('Driving licence', 'Older photo', '#dddddd'), 1, 1]);
doc(at('Driv'), { title: 'Driving licence', people: 'Stefan', issued: day(-4550), expires: day(-900) }, ['Front', 'licence-old.svg', () => card('Driving licence', 'Previous card', '#ead9f3')]);
doc(at('Cert'), { title: 'Marriage certificate', issued: '2022-06-18' }, ['Page 1', 'marriage.svg', () => paper('Certificate of marriage', 'Example Register Office')]);
for (let i = 0; i < 2; i++) doc(at('Insu'), { title: 'Home insurance', provider: 'Home Cover Co', reference: `HOME-${2 - i}`, amount: [228, 210][i], issued: day(-344 - i * 365), expires: day(21 - i * 365), notes: i ? '' : 'Ask about bike cover at renewal' }, ['Page 1', `home-${i}.pdf`, () => pdf(['Home insurance', 'Home Cover Co', `Yearly cost: £${[228, 210][i]}`], ['Policy details', 'Example only'])]);
for (let i = 0; i < 4; i++) { const a = [112.4, 108.15, 121.9, 97.32][i]; doc(at('Bills'), { title: 'Gas and electric', provider: 'Energy Co', reference: 'A-000000', amount: a, issued: day(-12 - i * 30) }, ['Page 1', `energy-${i}.pdf`, () => pdf(['Your energy bill', 'Energy Co', `To pay: £${a.toFixed(2)}`])]); }
for (let i = 0; i < 3; i++) doc(at('State'), { title: 'Joint account', provider: 'Example Bank', issued: day(-5 - i * 30) }, ['Page 1', `joint-${i}.csv`, () => statement(5 + i * 30)]);
doc(at('Rece'), { title: 'Washing machine', provider: 'Appliance Shop', amount: 429, issued: day(-400), expires: day(330) }, ['Receipt', 'washer.svg', () => paper('Receipt', 'Appliance Shop')]);
put(at('Cert'), 'Degree 2012-07-01.svg', () => paper('Degree certificate', 'Example University'));
put(at('Bills'), 'scan003.pdf', () => pdf(['Water bill', 'Water Co', 'To pay: £118.20']));

export const sampleDocuments = () => ({ documents: documents.map((d) => ({ ...d })), scans: scans.map((s) => ({ ...s })), docFolder: 'demo' });

const added = [];
export const demoDrive = {
  async folder() { return { id: 'demo', name: 'Example documents' }; },
  async searchFolders() { return [{ id: 'demo', name: 'Example documents' }]; },
  async tree() { return { root: { id: 'demo', name: 'Example documents' }, folders, files: [...files, ...added] }; },
  async blob(id) { const b = blobs.get(id); if (!b) throw new Error('That file is not in the example folder any more.'); return typeof b === 'function' ? b() : b; },
  async upload(folder, file, name) { const f = { id: 'new-' + newId(), name, mime: file.type, link: '', thumb: '', created: day(0), folder }; added.push(f); blobs.set(f.id, file); return f; },
  async checkSave() {},
};
