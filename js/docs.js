// The Documents section of the Records page: folders from Google Drive, with the details kept in the Sheet.
import { store, auth, AuthError, newId } from './store.js';
import { drive } from './drive.js';
import { kindOf, seriesOf, latestOf, newestFirst, scansOf, unfiledOf, guessFromName, scanFileName, folderIdFrom, parseCsv, fileKind } from './docs-data.js';

const ICON = {
  book: 'M6 3h12v18H6zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 17h6',
  id: 'M3 5h18v14H3zM8.5 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.5 16.5c.5-1.500 5.500-1.500 6 0M14 10h4M14 14h4',
  cert: 'M4 4h16v11H4zM8 8h8M8 11h5M14 15v6l2-1.500 2 1.500v-6',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4',
  car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2',
  house: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  bank: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  old: 'M4 4h16v5H4zM5 9h14v11H5zM10 13h4',
  folder: 'M3 6h6l2 2h10v11H3z',
};
const MAX_PDF_PAGES = 40, MAX_CSV_ROWS = 300, STALE_MS = 2 * 60 * 1000;
const SAVE_OK = 'hf-drive-save';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const daysTo = (iso) => Math.round((new Date(iso + 'T00:00') - new Date(today() + 'T00:00')) / 86400000);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// h: helpers shared with app.js
export function makeDocs(h) {
  const { esc, gbp, fmtDate, toast, openForm, state, save, line } = h;
  const $ = (s, el = document) => el.querySelector(s);
  const dlg = $('#dialog');

  /* ---------- the Drive folder ---------- */

  let lib = { status: 'idle', at: 0, tree: null, error: '' };
  let query = '', found = null; // found: folders matching a name typed while choosing
  const blobs = new Map(); // files opened lately, in memory only
  const rootId = () => String((state.data && state.data.settings.docFolder) || '');
  const files = () => (lib.tree ? lib.tree.files : []);
  const folders = () => (lib.tree ? lib.tree.folders : []);
  const fileById = (id) => files().find((f) => f.id === id);
  const folderName = (id) => (folders().find((f) => f.id === id) || { name: '' }).name;
  const kind = (id) => kindOf(folderName(id));
  const unfiled = () => unfiledOf(files(), state.data.scans, state.data.documents);

  async function loadTree() {
    const root = rootId(), mine = lib = { ...lib, status: 'loading', error: '' };
    try {
      const tree = await drive.tree(root);
      if (lib === mine) lib = { status: 'ready', at: Date.now(), tree, error: '', root };
    } catch (e) {
      if (lib !== mine) return;
      lib = { ...lib, status: 'error', at: Date.now(), error: e.message };
      if (e instanceof AuthError) h.handleError(e);
    }
    if (state.view === 'records' && state.recTab === 'documents' && document.activeElement?.id !== 'doc-search') h.render();
  }
  function forget() { lib = { status: 'idle', at: 0, tree: null, error: '' }; blobs.clear(); query = ''; found = null; }

  async function blobOf(id) {
    if (!blobs.has(id)) {
      blobs.set(id, drive.blob(id));
      if (blobs.size > 12) blobs.delete(blobs.keys().next().value);
    }
    try { return await blobs.get(id); } catch (e) { blobs.delete(id); throw e; }
  }

  /* ---------- lists ---------- */

  const mine = (d) => d.people === 'Both' || d.people === state.person;
  const docs = () => state.data.documents.filter(mine);
  const scans = (d) => scansOf(d, state.data.scans);
  const thumb = (f) => {
    const k = f ? fileKind(f) : 'other';
    const label = !f ? '–' : k === 'image' ? '' : (/\.([a-z0-9]{2,4})$/i.exec(f.name || f.fileName || '') || [0, 'File'])[1].toUpperCase();
    const src = f && f.thumb;
    return `<span class="thumb">${label || `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/></svg>`}${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">${k === 'pdf' ? '<i>PDF</i>' : ''}` : ''}</span>`;
  };
  const docThumb = (d) => { const s = scans(d).current[0]; return thumb(s ? fileById(s.fileId) || { ...s, name: s.fileName } : null); };
  const due = (d) => {
    const word = kind(d.folder).end;
    if (!d.expires || !word) return '';
    const n = daysTo(d.expires);
    if (n < 0) return `<span class="tag plain">${word === 'Warranty ends' ? 'Warranty ended' : 'Ended'} ${fmtDate(d.expires)}</span>`;
    return `<span class="tag ${n <= 90 ? 'end' : 'plain'}">${word} ${n <= 90 ? `in ${plural(n, 'day')}` : fmtDate(d.expires)}</span>`;
  };
  const row = (d, { older = false, folder = false } = {}) => `<button class="item compact" data-action="doc-open" data-id="${esc(d.id)}">${docThumb(d)}
    <div class="item-main"><div class="item-title">${esc(d.title)}</div>
    <div class="item-sub">${[folder && folderName(d.folder), d.provider, fmtDate(d.issued)].filter(Boolean).map((v, i, a) => (i === a.length - 1 && d.issued ? v : esc(v))).join(' · ')}</div>
    ${older ? '' : `<div class="tags">${d.people === 'Both' ? '<span class="tag">Both of you</span>' : ''}${due(d)}</div>`}</div>
    ${d.amount !== '' && d.amount !== undefined ? `<div class="item-side"><b>${gbp(d.amount, 2)}</b></div>` : ''}</button>`;
  const fileRow = (f, showFolder = true) => `<button class="item compact" data-action="doc-file" data-id="${esc(f.id)}">${thumb(f)}<div class="item-main"><div class="item-title">${esc(f.name)}</div>${showFolder ? `<div class="item-sub">in ${esc(folderName(f.folder))}</div>` : ''}</div></button>`;
  const earlier = (list) => (list.length ? `<details class="ended"><summary>${list.length} earlier</summary><div class="list">${list.map((o) => row(o, { older: true })).join('')}</div></details>` : '');

  function tiles() {
    const left = unfiled();
    return `<div class="folders">${folders().map((f) => {
      const n = docs().filter((d) => d.folder === f.id).length, u = left.filter((x) => x.folder === f.id).length;
      return `<a class="folder" href="#records-${esc(f.id)}"><svg class="doc-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[kindOf(f.name).icon]}"/></svg><span><b>${esc(f.name)}</b><small>${n ? plural(n, 'document') : u ? plural(u, 'file') : 'Empty'}</small></span></a>`;
    }).join('')}</div>`;
  }

  function results() {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return tiles();
    const hit = (...v) => { const t = v.join(' ').toLowerCase(); return words.every((w) => t.includes(w)); };
    const rows = newestFirst(docs().filter((d) => hit(d.title, d.provider, d.notes, d.reference, folderName(d.folder), fmtDate(d.issued)))).slice(0, 100).map((d) => row(d, { folder: true }));
    const loose = unfiled().filter((f) => hit(f.name, folderName(f.folder))).slice(0, 50).map((f) => fileRow(f));
    return rows.length + loose.length ? `<div class="list">${rows.join('')}${loose.join('')}</div>` : '<p class="hint">Nothing matches.</p>';
  }

  const connectCard = () => h.card('Connect Google Drive', `<p>To show your documents here, the app needs to see the files in your Google Drive and add new ones.</p>
    <p class="hint">Google will ask you to approve this. It lets the app read any file in your Drive, but only change files the app added. Tick every box Google shows.</p>
    <button class="btn primary" data-action="drive-connect">Connect Google Drive</button>`);
  const chooseCard = () => h.card('Choose your documents folder', `<p>In Google Drive, open the folder’s ⋮ menu, choose Share, then Copy link, and paste it here. Or type the folder’s name.</p>
    <form id="doc-folder-form" class="inline-form"><input name="folder" placeholder="Drive link or folder name" aria-label="Drive link or folder name" autocomplete="off"><button class="btn primary">Find folder</button></form>
    ${found ? (found.length ? `<div class="list found">${found.map((f) => `<button class="item compact" data-action="doc-choose" data-id="${esc(f.id)}"><div class="item-main"><div class="item-title">${esc(f.name)}</div></div><span>Use this ›</span></button>`).join('')}</div>` : '<p class="hint">No folder with that name. Try pasting its link.</p>') : ''}
    <p class="hint">You only do this once. The other phone picks it up from your data sheet.</p>`);

  function section() {
    if (!state.numbersLoaded || (!store.demo && !auth.token())) return h.empty('Sign in to see your documents. They are never stored on this device.', 'sign-in', 'Sign in');
    if (!store.demo && !auth.hasDrive()) return connectCard();
    if (!rootId()) return chooseCard();
    if (lib.tree && lib.root !== rootId()) forget();
    if (lib.status === 'idle' || (lib.status === 'ready' && Date.now() - lib.at > STALE_MS)) loadTree();
    if (!lib.tree) {
      return lib.status === 'error' ? `<div class="empty"><p>${esc(lib.error)}</p><button class="btn primary" data-action="doc-reload">Try again</button>${/allowed/.test(lib.error) ? ' <button class="btn" data-action="drive-connect">Connect Google Drive</button>' : ''}</div>`
        : '<div class="empty"><div class="spinner" style="margin:0 auto 12px"></div><p>Opening your Drive folder…</p></div>';
    }
    if (state.folder && folderName(state.folder)) return folderPage(state.folder);
    const left = unfiled().length;
    return `<div class="doc-bar"><input id="doc-search" class="doc-search" type="search" placeholder="Search documents" aria-label="Search documents" value="${esc(query)}"><button class="btn" data-action="doc-add">＋ Add</button></div>
      <div id="doc-results">${results()}</div>
      ${left ? `<div class="row-actions"><button class="btn small ghost doc-loose" data-action="doc-unfiled">${plural(left, 'file')} without details ›</button></div>` : ''}`;
  }

  function folderPage(id) {
    const here = docs().filter((d) => d.folder === id), list = latestOf(here), loose = unfiled().filter((f) => f.folder === id);
    return `<div class="folder-head"><a class="icon-btn" href="#records" aria-label="Back to all folders">←</a><h2>${esc(folderName(id))}</h2><button class="btn small" data-action="doc-add">＋ Add</button></div>
      ${list.map((d) => `<div class="list">${row(d)}</div>${earlier(seriesOf(d, here).slice(1))}`).join('') || h.empty(`No documents with details for ${state.person} yet.`)}
      ${loose.length ? `<details class="ended" ${list.length ? '' : 'open'}><summary>${plural(loose.length, 'file')} without details</summary><div class="list">${loose.slice(0, 200).map((f) => fileRow(f, false)).join('')}</div></details>` : ''}`;
  }

  /* ---------- looking at a document ---------- */

  let shown = null; // { doc, file, slides: [{ scan, url, text, name }], urls }
  function drop() { if (shown) shown.urls.forEach((u) => URL.revokeObjectURL(u)); shown = null; }
  dlg.addEventListener('close', () => { drop(); if ($('.doc-sheet', dlg)) dlg.innerHTML = ''; });

  const linkName = (link) => {
    const [type, id] = String(link || '').split(':');
    const b = (type === 'bill' ? state.data.bills : type === 'outgoing' ? state.data.outgoings : []).find((r) => String(r.id) === id);
    return b ? { name: b.name, page: type === 'bill' ? 'bills' : 'money' } : null;
  };
  const numberOf = (d) => state.data.numbers.find((n) => d.numberId && String(n.id) === String(d.numberId));

  function open(doc, file) {
    drop();
    const k = kind(doc ? doc.folder : file.folder);
    const { current, older } = doc ? scans(doc) : { current: [{ fileId: file.id, fileName: file.name, label: file.name }], older: [] };
    const series = doc ? seriesOf(doc, docs()) : [], isLatest = !doc || series[0] === doc, old = series.filter((o) => o !== doc);
    const number = doc && isLatest && k.number ? numberOf(doc) : null, linked = doc && linkName(doc.link);
    const fact = (label, value) => (label && value ? line(label, value) : '');
    dlg.innerHTML = `<div class="sheet doc-sheet"><header><h2>${esc(doc ? doc.title : file.name)}</h2><button type="button" class="icon-btn" data-action="doc-close" aria-label="Close">✕</button></header>
      <div class="body">
        ${isLatest ? '' : `<p class="banner">This is an earlier one. <button class="btn small" data-action="doc-open" data-id="${esc(series[0].id)}">See latest</button></p>`}
        <div class="scans" tabindex="0" aria-label="Scans">${current.length ? '' : '<p class="hint">No scan added yet.</p>'}</div>
        <div class="doc-acts">${current.length ? `<button class="btn small" data-action="doc-copy">⧉ Copy</button><button class="btn small" data-action="doc-drive">Open in Drive</button>${doc ? '<button class="btn small" data-action="doc-replace">Replace scan</button>' : ''}` : ''}${doc ? '<button class="btn small" data-action="doc-page">Add page</button>' : ''}</div>
        ${doc ? `${line('Whose', doc.people === 'Both' ? 'Both of you' : doc.people)}
        ${number && String(number.value).trim() ? `<div class="line"><span>Number</span><b class="doc-num"><code class="secret" data-secret="${esc(number.value)}">••••••</code><button class="icon-btn" data-action="reveal" aria-label="Show">👁</button><button class="icon-btn" data-action="copy" data-value="${esc(number.value)}" aria-label="Copy number">⧉</button></b></div>` : ''}
        ${fact(k.provider || 'Company', esc(doc.provider))}${fact(k.ref || 'Reference', esc(doc.reference))}${doc.amount === '' || doc.amount === undefined ? '' : line('Amount', gbp(doc.amount, 2))}
        ${fact(k.date, fmtDate(doc.issued))}${fact(k.end || 'Ends', fmtDate(doc.expires))}
        ${linked ? line('Linked payment', `<a href="#${linked.page}" data-action="doc-go">${esc(linked.name)} ›</a>`) : ''}
        ${doc.notes ? `<p class="hint">${esc(doc.notes)}</p>` : ''}
        ${older.length ? `<details class="ended"><summary>${plural(older.length, 'older scan')} of this one</summary><div class="list">${older.map((s) => `<button class="item compact" data-action="doc-old-scan" data-id="${esc(s.fileId)}">${thumb(fileById(s.fileId) || { ...s, name: s.fileName })}<div class="item-main"><div class="item-title">${esc(s.label)}</div><div class="item-sub">Added ${fmtDate(s.added)}</div></div></button>`).join('')}</div></details>` : ''}
        ${isLatest ? earlier(old) : ''}` : `<p class="hint">In ${esc(folderName(file.folder))}. Add its details to group it with others and find it by date, company or person.</p>`}
      </div>
      <footer>${doc ? `<button class="btn ghost" data-action="doc-edit">Edit details</button><button class="btn primary" data-action="doc-next">${k.next}</button>` : '<span></span><button class="btn primary" data-action="doc-describe">Add details</button>'}</footer></div>`;
    if (!dlg.open) dlg.showModal();
    $('.body', dlg).scrollTop = 0;
    const view = shown = { doc, file, scans: current, slides: [], urls: [] };
    const strip = $('.scans', dlg);
    current.forEach((scan) => {
      const holder = document.createElement('figure');
      holder.innerHTML = '<div class="wait"><div class="spinner"></div></div><figcaption></figcaption>';
      strip.append(holder);
      const slide = { scan, holder };
      view.slides.push(slide);
      fill(view, slide).catch((e) => {
        if (shown !== view) return;
        if (e instanceof AuthError) h.handleError(e);
        $('.wait', holder).innerHTML = `<p class="hint">${esc(e.message || 'This file could not be shown.')}</p>`;
      }).finally(() => captions(view));
    });
  }

  function captions(view) {
    const n = view.slides.length;
    view.slides.forEach((s, i) => { $('figcaption', s.holder).textContent = `${n === 1 && s.scan.label === 'Page 1' ? s.scan.fileName : s.label || s.scan.label || s.scan.fileName}${n > 1 ? ` · ${i + 1} of ${n}` : ''}`; });
  }

  // Puts the file itself into its place in the strip.
  async function fill(view, slide) {
    const { scan, holder } = slide, file = fileById(scan.fileId) || { id: scan.fileId, name: scan.fileName, mime: scan.mime };
    const put = (el) => { $('.wait', holder)?.replaceWith(el); };
    const keep = (blob) => { const u = URL.createObjectURL(blob); view.urls.push(u); return u; };
    const picture = (s, src) => {
      const b = document.createElement('button');
      b.dataset.action = 'doc-zoom'; b.setAttribute('aria-label', 'Enlarge');
      const im = new Image(); im.alt = s.scan.label || s.scan.fileName || ''; im.src = src; s.url = src;
      b.append(im); return b;
    };
    const big = file.thumb ? file.thumb.replace(/=s\d+$/, '=s1600') : '';
    const fallback = (why) => {
      const box = document.createElement('div'); box.className = 'nopreview';
      if (big) { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.alt = ''; im.src = big; im.onerror = () => im.remove(); box.append(im); }
      const p = document.createElement('p'); p.className = 'hint'; p.textContent = why; box.append(p); put(box);
    };
    const type = fileKind(file);
    if (type === 'other') return fallback('This kind of file can’t be read here. Use Open in Drive.');
    const blob = await blobOf(file.id);
    if (shown !== view) return;
    if (type === 'csv') {
      slide.text = await readText(blob);
      const rows = parseCsv(slide.text), width = Math.max(1, ...rows.slice(0, MAX_CSV_ROWS).map((r) => r.length));
      const box = document.createElement('div'); box.className = 'csv';
      const cells = (r, t) => Array.from({ length: width }, (_, i) => `<${t}>${esc(r[i] ?? '')}</${t}>`).join('');
      box.innerHTML = `<table>${rows.slice(0, MAX_CSV_ROWS).map((r, i) => `<tr>${cells(r, i ? 'td' : 'th')}</tr>`).join('')}</table>${rows.length > MAX_CSV_ROWS ? `<p class="hint">First ${MAX_CSV_ROWS} of ${rows.length} rows. Open in Drive for the rest.</p>` : ''}`;
      return put(box);
    }
    if (type === 'image') {
      const url = keep(blob), probe = new Image();
      probe.src = url;
      try { await probe.decode(); } catch { if (shown === view) fallback('This kind of picture can’t be enlarged or copied here. Use Open in Drive.'); return; }
      if (shown === view) put(picture(slide, url));
      return;
    }
    // PDF: every page becomes a picture, drawn when it is about to be seen.
    const pdf = await openPdf(blob);
    if (shown !== view) { pdf.loadingTask.destroy(); return; }
    const count = Math.min(pdf.numPages, MAX_PDF_PAGES), name = scan.label;
    const pages = Array.from({ length: count }, (_, i) => {
      if (!i) return Object.assign(slide, { label: pdf.numPages > 1 ? `Page 1` : name });
      const el = document.createElement('figure'); el.innerHTML = '<div class="wait"><div class="spinner"></div></div><figcaption></figcaption>';
      return { scan, holder: el, label: `Page ${i + 1}` };
    });
    pages.slice(1).reduce((after, p) => { after.after(p.holder); return p.holder; }, holder);
    view.slides.splice(view.slides.indexOf(slide), 1, ...pages);
    if (pdf.numPages > count) pages.at(-1).label += ` (${pdf.numPages} in all: open in Drive for the rest)`;
    const draw = async (p, i) => {
      const page = await pdf.getPage(i + 1), at1 = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(1600 / at1.width, 2400 / at1.height) });
      const c = document.createElement('canvas'); c.width = viewport.width; c.height = viewport.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
      const shot = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      c.width = c.height = 0;
      if (shown === view && shot) $('.wait', p.holder)?.replaceWith(picture(p, keep(shot)));
    };
    const seen = new IntersectionObserver((list) => list.forEach((e) => {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      const i = pages.findIndex((p) => p.holder === e.target);
      draw(pages[i], i).catch(() => { const w = $('.wait', e.target); if (w) w.innerHTML = '<p class="hint">This page could not be shown.</p>'; });
    }), { root: $('.scans', dlg), rootMargin: '0px 100% 0px 100%' });
    pages.forEach((p) => seen.observe(p.holder));
  }

  // Bank exports are often saved in the older Windows encoding, where a £ would otherwise turn into a question mark.
  async function readText(blob) {
    const bytes = await blob.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
  }
  let pdfjs = null;
  async function openPdf(blob) {
    if (!pdfjs) { pdfjs = await import('../vendor/pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; }
    try { return await pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise; } catch (e) {
      throw new Error(e.name === 'PasswordException' ? 'This PDF has a password. Use Open in Drive.' : 'This PDF could not be read. Use Open in Drive.');
    }
  }

  const slideNow = () => { const s = $('.scans', dlg); return shown.slides[Math.round(s.scrollLeft / (s.clientWidth + 10))] || shown.slides[0]; };
  async function png(src) {
    const im = new Image(); im.src = src; await im.decode();
    const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blank'))), 'image/png'));
  }

  /* ---------- adding and editing ---------- */

  // staged: [{ file } chosen on this device, or { drive } already in the folder]
  const filesField = (label, many, help = '') => ({ name: 'files', label, type: 'html', required: true,
    html: `<input type="hidden" name="files"><div class="staged"></div><label class="btn small file-btn">Take a photo or choose ${many ? 'files' : 'a file'}<input type="file" id="f_files" ${many ? 'multiple' : ''} accept="image/*,.pdf,.csv"></label>
      <select id="f_indrive" aria-label="Or use a file already in the folder"></select><p class="hint">${help || 'Photos, PDFs or CSVs. Add the front and back together.'}</p>` });
  function wireFiles(staged, folderNow, many) {
    const form = $('form', dlg), pick = $('#f_indrive', form), urls = [];
    const draw = () => {
      $('.staged', form).innerHTML = staged.map((s, i) => `<span class="thumb big">${s.url ? `<img src="${esc(s.url)}" alt="">` : thumb(s.drive || { name: s.file.name, mime: s.file.type })}<button type="button" data-drop="${i}" aria-label="Remove">✕</button></span>`).join('');
      form.elements.files.value = staged.length ? 'yes' : '';
      const left = unfiled().filter((f) => f.folder === folderNow() && !staged.some((s) => s.drive && s.drive.id === f.id));
      pick.hidden = !left.length;
      pick.innerHTML = '<option value="">Or use a file already in the folder…</option>' + left.map((f) => `<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('');
    };
    const put = (s) => { if (!many) staged.length = 0; staged.push(s); };
    form.addEventListener('change', (ev) => {
      if (ev.target === pick && pick.value) put({ drive: fileById(pick.value) });
      else if (ev.target.id === 'f_files') {
        for (const file of ev.target.files) {
          if (fileKind({ name: file.name, mime: file.type }) === 'other') { toast('Choose a photo, PDF or CSV.', 'bad'); continue; }
          const s = { file };
          if (file.type.startsWith('image/')) urls.push(s.url = URL.createObjectURL(file));
          put(s);
        }
        ev.target.value = '';
      } else if (ev.target.id !== 'f_folder') return;
      draw();
    });
    form.addEventListener('click', (ev) => { const b = ev.target.closest('[data-drop]'); if (b) { staged.splice(+b.dataset.drop, 1); draw(); } });
    dlg.addEventListener('close', () => urls.forEach((u) => URL.revokeObjectURL(u)), { once: true });
    draw();
  }

  // Uploads what is not in Drive yet. A file that made it is not sent twice if saving has to be tried again.
  async function toDrive(s, doc, label, version) {
    if (!s.drive) {
      try { s.drive = await drive.upload(doc.folder, s.file, scanFileName(doc, label, version, s.file.name)); if (!store.demo) localStorage.setItem(SAVE_OK, 'yes'); } catch (e) {
        if (e.save) localStorage.setItem(SAVE_OK, 'no');
        throw e;
      }
      if (lib.tree && !fileById(s.drive.id)) lib.tree.files.push(s.drive);
    }
    return s.drive;
  }
  const scanRow = (doc, page, label, version, f) => ({ id: newId(), document: doc.id, page, label, version, fileId: f.id, fileName: f.name, mime: f.mime || '', added: today() });

  // The number itself lives in the Numbers tab, so it is only ever kept once.
  async function numberFor(doc, value, latest) {
    const numbers = state.data.numbers, person = doc.people === 'Both' ? 'Joint' : doc.people, title = doc.title.toLowerCase();
    const row = numberOf(doc) || numbers.find((n) => n.person === person && [title, title + ' number'].includes(String(n.label).trim().toLowerCase()));
    if (!latest) return doc.numberId || '';
    if (value === '') return doc.numberId ? '' : row ? row.id : '';
    if (row && String(row.value) === value) return row.id;
    const item = row ? { ...row, value } : { id: newId(), person, label: doc.title, value, notes: '' };
    await store.upsert('Numbers', item);
    return item.id;
  }

  const cap = (k) => (v) => !!kind(v.folder)[k];
  function form({ doc = null, values = {}, staged = [], title }) {
    if (dlg.open) dlg.close();
    const folder = values.folder || state.folder || folders()[0].id, k = kindOf(folderName(folder));
    const latest = !doc || seriesOf(doc, docs())[0] === doc;
    const num = doc ? numberOf(doc) : values.numberId && numberOf(values);
    openForm({
      title, values: { people: state.person, ...values, folder, number: num ? String(num.value) : '' },
      fields: [
        ...(doc ? [] : [filesField('Scan', true)]),
        { name: 'folder', label: 'Folder', type: 'select', options: folders().map((f) => [f.id, f.name]), help: doc ? 'Only changes where it shows in the app. The file stays where it is in Drive.' : '' },
        { name: 'title', label: 'What it is', required: true, placeholder: 'Passport, Gas and electric…', help: 'Use the same name each time and the newest shows first.' },
        { name: 'people', label: 'Whose', type: 'segmented', options: ['Both', 'Stefan', 'Imogen'] },
        { name: 'number', label: 'Number', show: (v) => latest && cap('number')(v), help: 'Kept with your important numbers, so you only type it once.' },
        { name: 'provider', label: k.provider || 'Company', show: cap('provider') },
        { name: 'reference', label: k.ref || 'Reference', show: cap('ref') },
        { name: 'amount', label: 'Amount', type: 'money', show: cap('amount') },
        { name: 'issued', label: k.date, type: 'date', required: true },
        { name: 'expires', label: k.end || 'Ends', type: 'date', show: cap('end') },
        { name: 'link', label: 'Linked payment', type: 'select', show: cap('link'), options: [['', 'None'], ...state.data.bills.map((b) => ['bill:' + b.id, b.name]), ...state.data.outgoings.map((o) => ['outgoing:' + o.id, `${o.name} (${o.person})`])] },
        { name: 'notes', label: 'Notes', type: 'textarea' },
      ],
      onSave: ({ files: _, number, ...v }) => {
        if (v.expires && cap('end')(v) && v.expires < v.issued) { toast(`“${kind(v.folder).end}” is before “${kind(v.folder).date}”.`, 'bad'); return false; }
        const d = { numberId: '', ...(doc || { id: newId(), numberId: values.numberId || '' }), ...v };
        return save(async () => {
          const sides = kind(d.folder).sides || [], rows = [];
          for (const [i, s] of staged.entries()) {
            const label = sides[i] || `Page ${i + 1}`;
            rows.push(scanRow(d, i + 1, label, 1, await toDrive(s, d, staged.length > 1 || sides[i] ? label : '', 1)));
          }
          if (kind(d.folder).number) d.numberId = await numberFor(d, number, latest);
          if (rows.length) await store.addRows('Scans', rows);
          await store.upsert('Documents', d);
        }, doc ? 'Details updated' : 'Document added');
      },
      onDelete: doc && (() => save(async () => {
        await store.remove('Documents', doc.id);
        await store.removeWhere('Scans', (s) => String(s.document) === String(doc.id));
      }, 'Details removed. The file is still in Drive.')),
      deleteLabel: 'Remove details',
    });
    if (!doc) wireFiles(staged, () => $('#f_folder').value, true);
    $('#f_folder').addEventListener('change', (ev) => { // the wording follows the folder
      const n = kind(ev.target.value);
      for (const [name, text] of [['provider', n.provider], ['reference', n.ref], ['issued', n.date], ['expires', n.end]]) if (text) $(`[data-field="${name}"] > label`).textContent = text;
    });
  }

  function scanForm(doc, replaces) {
    const all = state.data.scans.filter((s) => String(s.document) === String(doc.id)), staged = [];
    const page = replaces ? replaces.page : Math.max(0, ...all.map((s) => s.page)) + 1;
    const label = replaces ? replaces.label : (kind(doc.folder).sides || [])[page - 1] || `Page ${page}`;
    const version = replaces ? Math.max(...all.filter((s) => s.page === page).map((s) => s.version)) + 1 : 1;
    dlg.close();
    openForm({
      title: replaces ? `Replace ${label}` : 'Add a page',
      fields: [filesField(replaces ? 'New scan' : label, false, replaces ? 'The details stay the same. The old scan is kept, under “older scans”.' : 'Shown after the pages already there.')],
      onSave: () => save(async () => { await store.addRows('Scans', [scanRow(doc, page, label, version, await toDrive(staged[0], doc, label, version))]); }, replaces ? 'Scan replaced' : 'Page added'),
    });
    wireFiles(staged, () => doc.folder, false);
  }

  /* ---------- connecting ---------- */

  async function checkSave(tell) {
    try { await drive.checkSave(rootId()); localStorage.setItem(SAVE_OK, 'yes'); if (tell) toast('The app can save new scans here', 'good'); } catch (e) {
      if (e instanceof AuthError) return h.handleError(e);
      localStorage.setItem(SAVE_OK, e.save ? 'no' : '');
      console.warn(e.reason || e);
      if (tell) toast(e.message, 'bad');
    }
  }
  async function choose(id) {
    try {
      const f = await drive.folder(id);
      found = null;
      if (await save(() => store.saveSettings({ docFolder: f.id }), `Using “${f.name}”`)) { forget(); h.render(); await checkSave(); if (state.view === 'options') h.render(); }
    } catch (e) { if (e instanceof AuthError) h.handleError(e); else toast(e.message, 'bad'); }
  }
  async function connect() {
    try { await auth.connectDrive(); } catch (e) { toast(e.message, 'bad'); return; }
    state.needsSignIn = false; forget(); h.render();
    toast('Google Drive connected', 'good');
    if (rootId()) await checkSave();
  }
  function settingsCard() {
    if (store.demo) return '';
    const ok = localStorage.getItem(SAVE_OK), on = auth.hasDrive();
    return h.card('Documents', `
      ${line('Google Drive', on ? 'Connected' : 'Not connected')}
      ${line('Folder', rootId() ? (lib.tree ? esc(lib.tree.root.name) : 'Chosen') : 'Not chosen yet')}
      ${on && rootId() && ok ? line('Saving new scans', ok === 'yes' ? 'Works' : 'Google refused') : ''}
      ${on ? `<button class="btn small" data-action="doc-change-folder">${rootId() ? 'Change folder' : 'Choose folder'}</button>${rootId() ? ' <button class="btn small ghost" data-action="doc-check-save">Check saving</button>' : ''}` : '<button class="btn small" data-action="drive-connect">Connect Google Drive</button>'}`);
  }

  document.addEventListener('input', (ev) => { if (ev.target.id === 'doc-search') { query = ev.target.value; $('#doc-results').innerHTML = results(); } });
  document.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'doc-folder-form') return;
    ev.preventDefault();
    const text = ev.target.elements.folder.value.trim(), id = folderIdFrom(text);
    if (!text) return;
    if (id) return choose(id);
    try { found = await drive.searchFolders(text); if (dlg.open) { dlg.close(); } h.render(); } catch (e) { if (e instanceof AuthError) h.handleError(e); else toast(e.message, 'bad'); }
  });
  // A thumbnail that will not load leaves the file's type showing underneath.
  document.addEventListener('error', (ev) => { if (ev.target.matches && ev.target.matches('.thumb img')) { ev.target.nextElementSibling?.remove(); ev.target.remove(); } }, true);

  const find = (id) => state.data.documents.find((d) => String(d.id) === String(id));
  return {
    section, settingsCard, forget,
    actions: {
      'drive-connect': connect,
      'doc-reload': () => { loadTree(); h.render(); },
      'doc-choose': (el) => choose(el.dataset.id),
      'doc-check-save': async () => { await checkSave(true); h.render(); },
      'doc-change-folder': () => openForm({
        title: 'Documents folder', fields: [{ name: 'folder', label: 'Drive link to the folder', required: true, help: 'In Google Drive: ⋮ on the folder, Share, Copy link.' }],
        onSave: async (v) => { const id = folderIdFrom(v.folder); if (!id) { toast('That does not look like a Drive folder link.', 'bad'); return false; } await choose(id); return true; },
      }),
      'doc-open': (el) => open(find(el.dataset.id)),
      'doc-file': (el) => { const f = fileById(el.dataset.id); if (f) open(null, f); },
      'doc-old-scan': (el) => {
        const s = state.data.scans.find((x) => x.fileId === el.dataset.id), f = fileById(el.dataset.id);
        if (!f) return toast('That file is no longer in the folder.', 'bad');
        const view = shown, slide = { scan: { ...s, label: `${s.label}, older` }, holder: document.createElement('figure') };
        slide.holder.innerHTML = '<div class="wait"><div class="spinner"></div></div><figcaption></figcaption>';
        $('.scans', dlg).append(slide.holder); view.slides.push(slide); el.remove();
        fill(view, slide).catch((e) => { const w = $('.wait', slide.holder); if (w) w.textContent = e.message; }).finally(() => { captions(view); slide.holder.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      },
      'doc-close': () => dlg.close(),
      'doc-add': () => form({ title: 'Add a document' }),
      'doc-edit': () => { const d = shown.doc; form({ doc: d, values: d, title: 'Edit details' }); },
      'doc-next': () => {
        const { folder, title, people, provider, reference, link, numberId } = shown.doc, next = kind(folder).next;
        form({ title: next, values: next === 'Add another' ? { folder, people } : { folder, title, people, provider, reference, link, numberId } });
      },
      'doc-describe': () => { const f = shown.file; form({ title: 'Add details', values: { folder: f.folder, ...guessFromName(f.name) }, staged: [{ drive: f }] }); },
      'doc-replace': () => { const s = slideNow(); if (s) scanForm(shown.doc, state.data.scans.find((x) => x.id === s.scan.id)); },
      'doc-page': () => scanForm(shown.doc, null),
      'doc-go': (el) => { dlg.close(); location.hash = el.getAttribute('href'); },
      'doc-drive': () => {
        const s = slideNow(), f = s && fileById(s.scan.fileId);
        if (store.demo) toast('With your own data, this opens the file in Google Drive.');
        else if (f && f.link) window.open(f.link, '_blank', 'noopener'); else toast('That file is no longer in the folder.', 'bad');
      },
      'doc-zoom': (el) => {
        const o = document.createElement('div'); o.className = 'zoom';
        o.innerHTML = '<button class="btn" aria-label="Close">✕ Close</button><div></div>';
        const im = new Image(); im.src = $('img', el).src; im.alt = ''; o.lastChild.append(im);
        o.addEventListener('click', (ev) => { if (ev.target === im) im.classList.toggle('in'); else o.remove(); });
        dlg.append(o); $('button', o).focus();
      },
      'doc-copy': async () => {
        const s = slideNow();
        try {
          if (s.text !== undefined) await navigator.clipboard.writeText(s.text);
          else if (s.url) await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(s.url) })]);
          else return toast('There is no picture to copy yet.');
          toast(s.text !== undefined ? 'Table copied' : 'Picture copied', 'good');
        } catch (e) { console.warn(e); toast('Could not copy on this device', 'bad'); }
      },
      'doc-unfiled': () => {
        const left = unfiled().sort((a, b) => folderName(a.folder).localeCompare(folderName(b.folder)));
        dlg.innerHTML = `<div class="sheet doc-sheet"><header><h2>Files without details</h2><button class="icon-btn" data-action="doc-close" aria-label="Close">✕</button></header><div class="body"><p class="hint">These are in your Drive folder already. Tap one to look at it or say what it is. Nothing is moved or renamed.</p><div class="list">${left.slice(0, 50).map((f) => fileRow(f)).join('')}</div>${left.length > 50 ? `<p class="hint">And ${left.length - 50} more. Open a folder to see all of its files.</p>` : ''}<br></div></div>`;
        if (!dlg.open) dlg.showModal();
      },
    },
  };
}
