import { CONFIG } from './config.js';
import { store, auth, AuthError, TABS } from './store.js';
import { compute, ordinal, evalCost, num, truthy, monthsBetween, ym, addressTotals, PEOPLE, FREQ, normSplit, normFreq, isoDate } from './calc.js';
import { logoUrl, initials, shrinkPicture, isPicture, domainOf } from './logos.js';
import { sampleData } from './sample.js';
import { lock } from './lock.js';
import { makeDocs } from './docs.js';
import { sampleDocuments } from './drive-demo.js';
import { checkForUpdate, justUpdated } from './update.js';

/* ---------------- helpers ---------------- */

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gbp = (n, dp) => {
  const v = Number(n) || 0;
  const d = dp ?? (Math.round(v) === v ? 0 : 2);
  return (v < 0 ? '−£' : '£') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
};
const pct = (x) => (Math.round(x * 1000) / 10).toLocaleString('en-GB') + '%';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const state = {
  data: null, calc: null, numbersLoaded: false,
  view: 'home', recTab: 'documents', folder: '',
  me: localStorage.getItem('hf-me') || '', // whose device this is: asked once after sign-in
  person: localStorage.getItem('hf-me') || PEOPLE[0], // whose tab is open
  phase: 'loading', error: '', busy: 0,
};

const ROUTES = ['home', 'bills', 'money', 'records', 'options'];

function toast(msg, kind = '') {
  // A pop-up covers the rest of the page, so the message goes inside it while one is open.
  const t = toast.el ||= $('#toast'), dlg = $('#dialog');
  (dlg.open ? dlg : document.body).append(t);
  t.textContent = msg; t.className = 'toast show ' + kind;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.className = 'toast'; document.body.append(t); }, 3200);
}

function setBusy(on) {
  state.busy += on ? 1 : -1;
  document.body.classList.toggle('busy', state.busy > 0);
}

/* ---------------- loading & saving ---------------- */

function setData(data) {
  data.addresses = (data.addresses || []).map((a) => ({ ...a, dateIn: isoDate(a.dateIn), dateOut: isoDate(a.dateOut) }));
  data.checklist = (data.checklist || []).map((c) => ({ ...c, changed: truthy(c.changed) }));
  data.bills = (data.bills || []).map((b) => ({ ...b, split: normSplit(b.split), frequency: normFreq(b.frequency), space: truthy(b.space) ? 'Yes' : 'No', endDate: isoDate(b.endDate) }));
  data.outgoings = (data.outgoings || []).map((o) => ({ ...o, endDate: isoDate(o.endDate) }));
  const cap = (v) => { const x = String(v ?? '').trim().toLowerCase(); return x === 'imogen' ? 'Imogen' : x === 'stefan' ? 'Stefan' : x; };
  for (const k of ['outgoings', 'spaces', 'numbers']) data[k] = (data[k] || []).map((r) => ({ ...r, person: cap(r.person) || (k === 'numbers' ? 'Joint' : r.person) }));
  for (const k of ['addresses', 'checklist']) data[k] = data[k].map((r) => ({ ...r, people: ['stefan', 'imogen'].includes(String(r.people).trim().toLowerCase()) ? cap(r.people) : 'Both' }));
  data.documents = (data.documents || []).map((d) => ({ ...d, people: ['Stefan', 'Imogen'].includes(cap(d.people)) ? cap(d.people) : 'Both', issued: isoDate(d.issued), expires: isoDate(d.expires) }));
  data.scans = (data.scans || []).map((s) => ({ ...s, page: num(s.page, 1), version: num(s.version, 1) }));
  state.data = data;
  state.calc = compute(data);
}

async function loadAll() {
  if (!store.demo) {
    if (!auth.configured()) { state.phase = 'unconfigured'; return render(); }
    if (!store.sheet.id()) { state.phase = auth.token() ? 'nosheet' : 'signedout'; return render(); }
    const cached = store.cached();
    if (cached && !state.data) { setData({ ...cached, numbers: [], documents: [], scans: [] }); state.phase = 'ready'; render(); }
    if (!auth.token()) { state.phase = cached ? 'ready' : 'signedout'; state.needsSignIn = true; return render(); }
  }
  try {
    setBusy(true);
    const data = await store.load();
    setData(data);
    state.numbersLoaded = true;
    state.needsSignIn = false;
    store.saveCache(data);
    state.phase = 'ready';
  } catch (e) {
    handleError(e);
  } finally { setBusy(false); render(); }
}

function handleError(e) {
  console.error(e);
  if (e instanceof AuthError) {
    state.needsSignIn = true;
    if (!state.data) state.phase = 'signedout';
    toast('Please sign in again to sync.');
  } else if (!state.data) {
    state.phase = 'error'; state.error = e.message;
  } else toast(e.message, 'bad');
}

async function save(fn, okMsg = 'Saved') {
  if (!store.demo && !auth.token()) { state.needsSignIn = true; render(); toast('Sign in first, then try again.', 'bad'); return false; }
  try {
    setBusy(true);
    await fn();
    const data = await store.load();
    setData(data); state.numbersLoaded = true; store.saveCache(data);
    render();
    toast(okMsg, 'good');
    return true;
  } catch (e) { handleError(e); render(); return false; } finally { setBusy(false); }
}

async function signIn() {
  try {
    await auth.signIn('');
    state.needsSignIn = false;
    await loadAll();
  } catch (e) { toast(e.message, 'bad'); }
}

/* ---------------- pop-up form ---------------- */

// fields: [{ name, label, type: text|number|money|select|toggle|date|textarea|day|cost|picture|html, options, help, required, show(values) }]
function openForm({ title, fields, values = {}, onSave, onDelete, deleteLabel = 'Delete' }) {
  const dlg = $('#dialog');
  const v = { ...values };
  const fieldHtml = (f) => {
    const val = v[f.name] ?? '';
    const id = 'f_' + f.name;
    let input;
    switch (f.type) {
      case 'select':
        input = `<select id="${id}" name="${f.name}">${f.options.map((o) => {
          const [ov, ol] = Array.isArray(o) ? o : [o, o];
          return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`;
        }).join('')}</select>`; break;
      case 'segmented':
        input = `<div class="seg" role="radiogroup">${f.options.map((o) => {
          const [ov, ol] = Array.isArray(o) ? o : [o, o];
          return `<label><input type="radio" name="${f.name}" value="${esc(ov)}" ${String(ov) === String(val) ? 'checked' : ''}><span>${esc(ol)}</span></label>`;
        }).join('')}</div>`; break;
      case 'toggle':
        input = `<label class="switch"><input type="checkbox" id="${id}" name="${f.name}" ${truthy(val) ? 'checked' : ''}><span></span></label>`; break;
      case 'textarea':
        input = `<textarea id="${id}" name="${f.name}" rows="2" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`; break;
      case 'money':
        input = `<div class="prefix"><span>£</span><input id="${id}" name="${f.name}" type="text" inputmode="decimal" value="${esc(val)}" placeholder="${esc(f.placeholder || '0')}" ${f.required ? 'required' : ''}></div>`; break;
      case 'number': case 'day':
        input = `<input id="${id}" name="${f.name}" type="number" inputmode="numeric" ${f.type === 'day' ? 'min="1" max="31"' : ''} value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''}>`; break;
      case 'date':
        input = `<input id="${id}" name="${f.name}" type="date" value="${esc(val)}" ${f.required ? 'required' : ''}>`; break;
      case 'picture':
        input = `<div class="picture"><input type="hidden" name="${f.name}" value="${esc(val)}"><img alt="" hidden>
          <label class="btn small">Choose a picture<input type="file" accept="image/*" id="${id}" data-picture="${f.name}"></label>
          <button type="button" class="btn small ghost" data-picture-clear="${f.name}">Remove</button></div>`; break;
      case 'html': input = f.html; break;
      case 'cost':
        input = `<div class="prefix"><span>£</span><input id="${id}" name="${f.name}" type="text" inputmode="text" value="${esc(val)}" placeholder="80 or 2*8*3" ${f.required ? 'required' : ''}></div><div class="hint" data-cost-for="${id}"></div>`; break;
      default:
        input = `<input id="${id}" name="${f.name}" type="text" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} autocomplete="off">`;
    }
    return `<div class="field ${f.type === 'toggle' ? 'row' : ''}" data-field="${f.name}"><label for="${id}">${esc(f.label)}</label>${input}${f.help ? `<div class="hint">${esc(f.help)}</div>` : ''}</div>`;
  };

  dlg.innerHTML = `<form method="dialog" class="sheet" novalidate>
    <header><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></header>
    <div class="body">${fields.map(fieldHtml).join('')}<p class="form-error" hidden></p></div>
    <footer>
      ${onDelete ? `<button type="button" class="btn danger ghost" data-delete>${esc(deleteLabel)}</button>` : '<span></span>'}
      <div><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Save</button></div>
    </footer></form>`;
  const form = $('form', dlg);

  const read = () => {
    const out = {};
    fields.forEach((f) => {
      if (f.type === 'toggle') out[f.name] = form.elements[f.name].checked ? 'Yes' : 'No';
      else if (f.type === 'segmented') { const c = form.querySelector(`input[name="${f.name}"]:checked`); out[f.name] = c ? c.value : ''; }
      else out[f.name] = form.elements[f.name].value.trim();
    });
    return out;
  };
  const refresh = () => {
    const cur = read();
    fields.forEach((f) => { if (f.show) form.querySelector(`[data-field="${f.name}"]`).hidden = !f.show(cur); });
    form.querySelectorAll('[data-cost-for]').forEach((h) => {
      const raw = form.querySelector('#' + h.dataset.costFor).value;
      const c = evalCost(raw);
      h.textContent = raw.trim() === '' ? 'A number, or a small sum such as 2*8*3' : Number.isFinite(c) ? `= ${gbp(c, 2)}` : 'Use only numbers and + − × ÷';
      h.classList.toggle('bad', raw.trim() !== '' && !Number.isFinite(c));
    });
  };
  const showPicture = (name) => {
    const box = form.querySelector(`[data-field="${name}"]`), val = form.elements[name].value;
    const img = $('img', box);
    img.hidden = !isPicture(val); if (!img.hidden) img.src = val; else img.removeAttribute('src');
    $('[data-picture-clear]', box).hidden = img.hidden;
  };
  form.querySelectorAll('[data-picture]').forEach((inp) => {
    const name = inp.dataset.picture;
    inp.addEventListener('change', async () => {
      if (!inp.files[0]) return;
      try { form.elements[name].value = await shrinkPicture(inp.files[0]); } catch (e) { toast(e.name === 'EncodingError' ? 'That file is not a picture this device can read.' : e.message, 'bad'); }
      inp.value = ''; showPicture(name);
    });
    form.querySelector(`[data-picture-clear="${name}"]`).addEventListener('click', () => { form.elements[name].value = ''; showPicture(name); });
    showPicture(name);
  });
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  refresh();

  const close = () => dlg.close();
  form.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const out = read();
    const err = fields.find((f) => f.required && !(f.show && !f.show(out)) && out[f.name] === '');
    const errEl = $('.form-error', form);
    if (err) { errEl.textContent = `${err.label} is needed.`; errEl.hidden = false; return; }
    const bad = fields.find((f) => (f.type === 'money' || f.type === 'number' || f.type === 'day') && out[f.name] !== '' && !Number.isFinite(num(out[f.name], NaN)) && !(f.show && !f.show(out)));
    if (bad) { errEl.textContent = `${bad.label} must be a number.`; errEl.hidden = false; return; }
    const badSite = fields.find((f) => f.name === 'website' && out.website !== '' && !domainOf(out.website));
    if (badSite) { errEl.textContent = 'The website should look like example.co.uk.'; errEl.hidden = false; return; }
    const badCost = fields.find((f) => f.type === 'cost' && !Number.isFinite(evalCost(out[f.name])));
    if (badCost) { errEl.textContent = `${badCost.label} must be a number or a simple sum.`; errEl.hidden = false; return; }
    fields.forEach((f) => { if (f.type === 'money' && out[f.name] !== '') out[f.name] = num(out[f.name]); if ((f.type === 'number' || f.type === 'day') && out[f.name] !== '') out[f.name] = num(out[f.name]); });
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Saving…';
    const ok = await onSave(out);
    if (ok !== false) close(); else { btn.disabled = false; btn.textContent = 'Save'; }
  });
  if (onDelete) {
    const del = $('[data-delete]', form);
    del.addEventListener('click', async () => {
      if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Tap again to delete'; del.classList.remove('ghost'); return; }
      del.disabled = true; del.textContent = 'Deleting…';
      const ok = await onDelete();
      if (ok !== false) close();
    });
  }
  dlg.showModal();
  const first = form.querySelector('.body input:not([type=radio]):not([type=checkbox]), .body select, .body textarea');
  if (first && window.matchMedia('(pointer:fine)').matches) first.focus();
}

/* ---------------- forms for each list ---------------- */

const END_DATE = { name: 'endDate', label: 'End date', type: 'date', help: 'Optional. The last day this is paid. After that it stops counting in the sums.' };
const SPLIT = [['equal', '50/50'], ['income', 'By income'], ['fixed', 'Fixed']];
const FREQS = [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['annual', 'Annual']];

function billForm(bill) {
  openForm({
    title: bill ? 'Edit bill' : 'Add a bill',
    values: bill || { owner: 'Joint', frequency: 'monthly', split: 'equal', space: 'Yes' },
    fields: [
      { name: 'name', label: 'Bill', required: true, placeholder: 'Gas and electric' },
      { name: 'supplier', label: 'Supplier', placeholder: 'Energy Co' },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'frequency', label: 'How often', type: 'segmented', options: FREQS },
      { name: 'dueDay', label: 'Due day of the month', type: 'day', placeholder: '7' },
      { name: 'dueMonth', label: 'Next due month', type: 'select', options: [['', '–'], ...MONTHS.map((m, i) => [i + 1, m])], show: (v) => v.frequency !== 'monthly' },
      END_DATE,
      { name: 'owner', label: 'Account in whose name', type: 'segmented', options: ['Joint', 'Stefan', 'Imogen'] },
      { name: 'split', label: 'Split', type: 'segmented', options: SPLIT, help: 'By income uses the income ratio from Settings. Any odd pound goes to Stefan.' },
      { name: 'imogenFixed', label: 'Imogen pays each month', type: 'money', show: (v) => v.split === 'fixed', required: true },
      { name: 'space', label: 'Paid from the joint Bills space', type: 'toggle' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      { name: 'website', label: 'Supplier’s website', placeholder: 'example.co.uk', help: 'Optional. Used to find the logo when the supplier’s name is not enough.' },
      { name: 'logo', label: 'Logo picture', type: 'picture', help: 'Optional. Replaces the automatic logo.' },
    ],
    onSave: (v) => save(() => store.upsert('Bills', { ...(bill || {}), ...v }), bill ? 'Bill updated' : 'Bill added'),
    onDelete: bill && (() => save(() => store.remove('Bills', bill.id), 'Bill deleted')),
  });
}

function outgoingForm(item, person) {
  openForm({
    title: item ? 'Edit outgoing' : `Add an outgoing for ${person}`,
    values: item || { person },
    fields: [
      { name: 'name', label: 'Outgoing', required: true, placeholder: 'Car insurance' },
      { name: 'amount', label: 'Monthly amount', type: 'money', required: true },
      END_DATE,
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSave: (v) => save(() => store.upsert('Outgoings', { ...(item || { person }), ...v })),
    onDelete: item && (() => save(() => store.remove('Outgoings', item.id), 'Deleted')),
  });
}

function spaceForm(item, person) {
  openForm({
    title: item ? 'Edit space' : `Add a space for ${person}`,
    values: item || { person, topUp: 'No' },
    fields: [
      { name: 'name', label: 'Space name', required: true, placeholder: 'Eating out' },
      { name: 'cost', label: 'Monthly cost', type: 'cost', required: true },
      { name: 'topUp', label: 'Top up to this amount', type: 'toggle', help: 'Just a record of how the space is set up in Starling. The sums always use the full amount.' },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'How the cost was worked out' },
    ],
    onSave: (v) => save(() => store.upsert('Spaces', { ...(item || { person }), ...v })),
    onDelete: item && (() => save(() => store.remove('Spaces', item.id), 'Deleted')),
  });
}

function numberForm(item, person) {
  openForm({
    title: item ? 'Edit number' : `Add a number for ${person}`,
    values: item || { person },
    fields: [
      { name: 'person', label: 'Whose', type: 'segmented', options: [...PEOPLE, 'Joint'] },
      { name: 'label', label: 'What it is', required: true, placeholder: 'NI number' },
      { name: 'value', label: 'Number', help: 'Leave empty to keep a place for it.' },
      { name: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Expiry date, issue number…' },
    ],
    onSave: (v) => save(() => store.upsert('Numbers', { ...(item || {}), ...v })),
    onDelete: item && (() => save(() => store.remove('Numbers', item.id), 'Deleted')),
  });
}

function addressForm(item) {
  openForm({
    title: item ? 'Edit address' : 'Add an address',
    values: item || { people: 'Both' },
    fields: [
      { name: 'people', label: 'Who lived here', type: 'segmented', options: ['Both', ...PEOPLE] },
      { name: 'street', label: 'Street', required: true },
      { name: 'town', label: 'Town' },
      { name: 'county', label: 'County' },
      { name: 'postcode', label: 'Postcode' },
      { name: 'dateIn', label: 'Moved in', type: 'date', required: true },
      { name: 'dateOut', label: 'Moved out', type: 'date', help: 'Leave empty for where you live now.' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSave: (v) => save(() => store.upsert('Addresses', { ...(item || {}), ...v })),
    onDelete: item && (() => save(() => store.remove('Addresses', item.id), 'Deleted')),
  });
}

function checklistForm(item) {
  openForm({
    title: item ? 'Edit company' : 'Add a company to update',
    values: item ? { ...item, changed: item.changed ? 'Yes' : 'No' } : { people: 'Both', changed: 'No' },
    fields: [
      { name: 'company', label: 'Company', required: true, placeholder: 'Bank, insurer, council…' },
      { name: 'people', label: 'For', type: 'segmented', options: ['Both', ...PEOPLE] },
      { name: 'changed', label: 'Address changed', type: 'toggle' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSave: (v) => save(() => store.upsert('Checklist', { ...(item || {}), ...v, changed: v.changed === 'Yes' })),
    onDelete: item && (() => save(() => store.remove('Checklist', item.id), 'Deleted')),
  });
}

function settingsForm(group) {
  const s = state.data.settings;
  const groups = {
    income: {
      title: 'Income and pay days',
      fields: [
        { name: 'incomeStefan', label: 'Stefan’s monthly take-home', type: 'money' },
        { name: 'payDayStefan', label: 'Stefan’s pay day', type: 'day', help: '1 to 28. Use 28 for “last working day”.' },
        { name: 'incomeImogen', label: 'Imogen’s monthly take-home', type: 'money' },
        { name: 'payDayImogen', label: 'Imogen’s pay day', type: 'day', help: '1 to 28. Use 28 for “last working day”.' },
      ],
    },
    split: {
      title: 'Split and shared space',
      fields: [
        { name: 'ratioOverride', label: 'Imogen’s share override (%)', type: 'number', help: 'Leave empty to split by income. A number here replaces the income ratio everywhere.' },
        { name: 'sharedSpace', label: 'Shared space contribution, each', type: 'money', help: 'What each of you pays into the joint shared space every month.' },
      ],
    },
    rounding: {
      title: 'Rounding',
      fields: [
        { name: 'billRound', label: 'Round each bill up to the next', type: 'money' },
        { name: 'soRound', label: 'Round the joint standing order to', type: 'money', help: 'Stefan’s share rounds up, Imogen’s rounds down.' },
        { name: 'spaceRound', label: 'Round each space up to the next', type: 'money' },
        { name: 'ratioRound', label: 'Round incomes for the ratio to the nearest', type: 'money' },
      ],
    },
  }[group];
  openForm({
    title: groups.title, values: s, fields: groups.fields,
    onSave: (v) => {
      for (const k of ['payDayStefan', 'payDayImogen']) if (k in v && v[k] !== '' && (v[k] < 1 || v[k] > 28)) { toast('Pay day must be 1 to 28.', 'bad'); return false; }
      if ('ratioOverride' in v && v.ratioOverride !== '' && (v.ratioOverride < 0 || v.ratioOverride > 100)) { toast('Override must be 0 to 100.', 'bad'); return false; }
      return save(() => store.saveSettings(v), 'Settings saved');
    },
  });
}

/* ---------------- pages ---------------- */

const card = (title, body, extra = '') => `<section class="card ${extra}">${title ? `<h3>${title}</h3>` : ''}${body}</section>`;
const line = (label, value, cls = '') => `<div class="line ${cls}"><span>${label}</span><b>${value}</b></div>`;
const empty = (text, action, label) => `<div class="empty"><p>${esc(text)}</p>${action ? `<button class="btn primary" data-action="${action}">${esc(label)}</button>` : ''}</div>`;

const forPerson = (row, p) => row.people === 'Both' || row.people === p;

function keyDates(p) {
  const x = state.calc.people[p];
  return `<div class="dates"><div><small>Pay day</small><b>${x.payDay === 28 ? 'Last working day' : ordinal(x.payDay)}</b></div>
    <div><small>Standing orders</small><b>${ordinal(x.soDay)}</b></div>
    <div><small>Spaces</small><b>${ordinal(x.spaceDay)}</b></div></div>`;
}

const endTag = (row) => (/^\d{4}-/.test(row.endDate || '') ? `<span class="tag end">ends ${fmtDate(row.endDate)}</span>` : '');

// Payments past their end date: kept so they can be looked up, edited or deleted.
const endedList = (rows, action, amount) => (rows.length ? `<details class="ended"><summary>Ended (${rows.length})</summary>
  <p class="hint">No longer counted in any of the sums.</p>
  <div class="list">${rows.map((r) => `<button class="item compact" data-action="${action}" data-id="${esc(r.id)}"><div class="item-main"><div class="item-title">${esc(r.name)}</div><div class="item-sub">ended ${fmtDate(r.endDate)}</div></div><div class="item-side"><b>${amount(r)}</b></div></button>`).join('')}</div></details>` : '');

function pageHome() {
  const c = state.calc, s = state.data.settings;
  const hasIncome = num(s.incomeStefan) || num(s.incomeImogen);
  const me = state.me, mine = c.people[me];
  return `
    ${!hasIncome ? `<div class="banner">Start by adding your incomes and pay days. <button class="btn small primary" data-action="settings-income">Add incomes</button></div>` : ''}
    <a class="hero-tile ${me.toLowerCase()}" href="#money"><small>${me}, you have left</small><b class="${mine.remaining < 0 ? 'neg' : ''}">${gbp(mine.remaining)}</b><span>a month</span></a>
    ${card('Standing orders to the joint Starling', `
      <div class="big-number">${gbp(c.jointSO.total)}<small> a month</small></div>
      ${line('Stefan', gbp(c.jointSO.stefan))}
      ${line('Imogen', gbp(c.jointSO.imogen))}
      ${line('Into the Bills space', gbp(c.billTotals.space))}
      <a class="more" href="#bills">See bills →</a>`)}
    ${card('Your key dates each month', keyDates(me))}
    ${card('How you split', `
      <div class="split-bar"><span class="imogen" style="width:${c.shareI * 100}%"></span></div>
      ${line('Imogen', pct(c.shareI))}
      ${line('Stefan', pct(1 - c.shareI))}
      ${line('Ratio (Imogen : Stefan)', esc(c.ratio))}
      ${s.ratioOverride !== '' ? '<p class="hint">Using your override instead of the income ratio.</p>' : ''}`)}
    ${card('Split a big purchase', `
      <div class="field"><label for="calc">Amount</label><div class="prefix"><span>£</span><input id="calc" type="text" inputmode="decimal" value="${esc(s.calcAmount)}" placeholder="500"></div></div>
      <div id="calc-out">${calcOut(num(s.calcAmount))}</div>`)}
  `;
}

function calcOut(amount) {
  const sh = state.calc.shareI;
  const im = Math.round(amount * sh * 100) / 100;
  return line('Imogen pays', gbp(im, 2)) + line('Stefan pays', gbp(amount - im, 2));
}

const PER = { monthly: '', quarterly: 'a quarter', annual: 'a year' };

function logo(b) {
  const url = logoUrl(b);
  return `<span class="bill-logo" aria-hidden="true">${esc(initials(b))}${url ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : ''}</span>`;
}

function pageBills() {
  const c = state.calc;
  const t = c.billTotals;
  const list = c.bills.map((b) => `
    <button class="item" data-action="edit-bill" data-id="${esc(b.id)}">
      ${logo(b)}
      <div class="item-main">
        <div class="item-title">${esc(b.name)}</div>
        <div class="item-sub">${[b.supplier, b.dueDay ? `due ${ordinal(num(b.dueDay))}${b.frequency !== 'monthly' && b.dueMonth ? ' ' + MONTHS[num(b.dueMonth) - 1] : ''}` : '', b.owner && b.owner !== 'Joint' ? `${b.owner}’s account` : ''].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="tags">${b.frequency !== 'monthly' ? `<span class="tag">${esc(b.frequency)}</span>` : ''}${truthy(b.space) ? '<span class="tag space">Bills space</span>' : ''}<span class="tag">${({ equal: '50/50', income: 'by income', fixed: 'fixed split' })[b.split] || '50/50'}</span>${endTag(b)}</div>
        ${b.notes ? `<div class="item-notes">${esc(b.notes)}</div>` : ''}
      </div>
      <div class="item-side"><b>${gbp(num(b.amount))}${PER[b.frequency] ? `<small> ${PER[b.frequency]}</small>` : ''}</b><small>Put aside ${gbp(b.toPay)}</small><small>S ${gbp(b.stefan)} · I ${gbp(b.imogen)}</small></div>
    </button>`).join('');
  return `
    <div class="totals four">
      <div><small>Bills cost</small><b>${gbp(t.raw, 2)}</b></div>
      <div><small>To put aside</small><b>${gbp(t.toPay)}</b></div>
      <div class="stefan"><small>Stefan</small><b>${gbp(t.stefan)}</b></div>
      <div class="imogen"><small>Imogen</small><b>${gbp(t.imogen)}</b></div>
    </div>
    <p class="hint center">A month, with quarterly and annual bills spread out. Rounding up builds a ${gbp(t.excess, 2)} buffer. Bills space: ${gbp(t.space)}.</p>
    ${c.bills.length ? `<div class="list">${list}</div>` : empty('No bills yet.', 'add-bill', 'Add your first bill')}
    ${endedList(c.endedBills, 'edit-bill', (b) => gbp(num(b.amount)))}
    <button class="fab" data-action="add-bill" aria-label="Add a bill">＋</button>`;
}

function personSwitch(active, opts = PEOPLE, action = 'switch-person') {
  return `<div class="seg big" role="tablist">${opts.map((p) => `<button role="tab" class="${p === active ? 'on' : ''}" data-action="${action}" data-value="${p}">${p}</button>`).join('')}</div>`;
}

function pageMoney() {
  const p = state.person, x = state.calc.people[p];
  const outs = x.outgoings.map((o) => `<button class="item compact" data-action="edit-outgoing" data-id="${esc(o.id)}"><div class="item-main"><div class="item-title">${esc(o.name)} ${endTag(o)}</div>${o.notes ? `<div class="item-notes">${esc(o.notes)}</div>` : ''}</div><div class="item-side"><b>${gbp(num(o.amount))}</b></div></button>`).join('');
  const spaces = x.spaces.map((s) => `<button class="item compact" data-action="edit-space" data-id="${esc(s.id)}"><div class="item-main"><div class="item-title">${esc(s.name)} ${truthy(s.topUp) ? '<span class="tag">top-up</span>' : ''}</div><div class="item-sub">${String(s.cost).match(/[*x×/+]/) ? `${esc(s.cost)} = ${gbp(s.costValue, 2)}` : ''}</div>${s.notes ? `<div class="item-notes">${esc(s.notes)}</div>` : ''}</div><div class="item-side"><b>${gbp(s.roundup)}</b></div></button>`).join('');
  return `
    ${personSwitch(p)}
    <section class="card summary ${p.toLowerCase()}">
      ${line('Take-home pay', gbp(x.income))}
      ${line('Shared bills', '−' + gbp(x.billsShare))}
      ${line('Shared space', '−' + gbp(x.shared))}
      ${line('Fixed outgoings', '−' + gbp(x.fixedTotal))}
      ${line('Personal spending (spaces)', '−' + gbp(x.spendTotal))}
      ${line('Left each month', gbp(x.remaining), 'total ' + (x.remaining < 0 ? 'neg' : ''))}
    </section>
    ${card('Key dates each month', keyDates(p))}
    <div class="section-head"><h3>Fixed outgoings</h3><button class="btn small" data-action="add-outgoing">＋ Add</button></div>
    ${outs ? `<div class="list">${outs}</div>` : empty('Nothing yet: charities, insurance, savings, subscriptions…', 'add-outgoing', 'Add an outgoing')}
    ${endedList(x.endedOutgoings, 'edit-outgoing', (o) => gbp(num(o.amount)))}
    <div class="section-head"><h3>Starling spaces</h3><button class="btn small" data-action="add-space">＋ Add</button></div>
    ${spaces ? `<div class="list">${spaces}</div>` : empty('No spaces yet.', 'add-space', 'Add a space')}
    <p class="hint">Keep a space called “Other (non-space)” as a buffer for spending with no space. It always sits at the bottom.</p>`;
}

function pageRecords() {
  const p = state.person;
  const head = (title, action) => `<div class="section-head"><h3>${title}</h3><button class="btn small" data-action="${action}">＋ Add</button></div>`;
  const bothTag = (people) => (people === 'Both' ? '<span class="tag">Both of you</span>' : '');

  let numbers;
  if (!state.numbersLoaded) numbers = empty('Important numbers are never stored on this device. Sign in to see them.', 'sign-in', 'Sign in');
  else {
    const all = state.data.numbers || [];
    const rows = [...all.filter((n) => n.person === p), ...all.filter((n) => !PEOPLE.includes(n.person))];
    numbers = rows.length ? `<div class="list">${rows.map((n) => {
      const blank = String(n.value ?? '').trim() === '';
      return `<div class="item compact num-row">
        <button class="item-main plain" data-action="edit-number" data-id="${esc(n.id)}">
          <div class="item-title">${esc(n.label)} ${PEOPLE.includes(n.person) ? '' : '<span class="tag">Joint</span>'}</div>
          ${blank ? '<div class="item-sub">Not added yet</div>' : `<code class="secret" data-secret="${esc(n.value)}">••••••</code>`}
          ${n.notes ? `<div class="item-notes">${esc(n.notes)}</div>` : ''}</button>
        ${blank ? '' : `<button class="icon-btn" data-action="reveal" aria-label="Show">👁</button>
        <button class="icon-btn" data-action="copy" data-value="${esc(n.value)}" aria-label="Copy">⧉</button>`}
      </div>`;
    }).join('')}</div>` : empty(`No numbers for ${p} yet.`, 'add-number', 'Add a number');
  }

  const places = (state.data.addresses || []).filter((a) => forPerson(a, p)).sort((a, b) => String(b.dateIn).localeCompare(String(a.dateIn)));
  const addresses = places.length ? `<p class="hint">${ym(addressTotals(places, p))} of history</p><div class="list">${places.map((a) => `
    <button class="item" data-action="edit-address" data-id="${esc(a.id)}">
      <div class="item-main"><div class="item-title">${esc(a.street)}</div>
      <div class="item-sub">${[a.town, a.county, a.postcode].filter(Boolean).map(esc).join(', ')}</div>
      <div class="item-sub">${fmtDate(a.dateIn)} – ${a.dateOut ? fmtDate(a.dateOut) : 'now'}</div>
      ${a.people === 'Both' ? `<div class="tags">${bothTag(a.people)}</div>` : ''}
      ${a.notes ? `<div class="item-notes">${esc(a.notes)}</div>` : ''}</div>
      <div class="item-side"><b>${ym(monthsBetween(a.dateIn, a.dateOut))}</b></div>
    </button>`).join('')}</div>` : empty('No addresses yet.', 'add-address', 'Add an address');

  const checks = (state.data.checklist || []).filter((c) => forPerson(c, p));
  const moving = checks.length ? `<p class="hint">${checks.filter((c) => c.changed).length} of ${checks.length} updated</p><div class="list">${checks.map((c) => `
    <div class="item compact check-row ${c.changed ? 'done' : ''}">
      <button class="check" data-action="toggle-check" data-id="${esc(c.id)}" aria-label="Changed">${c.changed ? '✓' : ''}</button>
      <button class="item-main plain" data-action="edit-check" data-id="${esc(c.id)}"><div class="item-title">${esc(c.company)} ${bothTag(c.people)}</div>
      ${c.notes ? `<div class="item-sub">${esc(c.notes)}</div>` : ''}</button>
    </div>`).join('')}</div>
    <div class="row-actions"><button class="btn small ghost" data-action="untick-all">Untick these for a new move</button></div>` : empty('List the companies to tell when you move.', 'add-check', 'Add a company');

  const tabs = {
    documents: ['Documents', () => docs.section()],
    numbers: ['Numbers', () => head('Important numbers', 'add-number') + numbers],
    addresses: ['Addresses', () => head('Address history', 'add-address') + addresses],
    moving: ['Moving', () => head('Moving checklist', 'add-check') + moving],
  };
  return `${personSwitch(p)}
    <div class="rec-tabs" role="tablist" aria-label="Records">${Object.entries(tabs).map(([k, [label]]) => `<button role="tab" aria-selected="${k === state.recTab}" class="${k === state.recTab ? 'on' : ''}" data-action="rec-tab" data-value="${k}">${label}</button>`).join('')}</div>
    ${tabs[state.recTab][1]()}`;
}

function pageSettings() {
  const s = state.data.settings;
  const sheetId = store.sheet.id();
  const link = sheetId ? `${location.origin}${location.pathname}?sheet=${encodeURIComponent(sheetId)}` : '';
  return `
    ${card('Income and pay days', `
      ${line('Stefan', `${gbp(num(s.incomeStefan))} · paid ${num(s.payDayStefan) === 28 ? 'last working day' : ordinal(num(s.payDayStefan))}`)}
      ${line('Imogen', `${gbp(num(s.incomeImogen))} · paid ${num(s.payDayImogen) === 28 ? 'last working day' : ordinal(num(s.payDayImogen))}`)}
      <button class="btn small" data-action="settings-income">Edit</button>`)}
    ${card('Split and shared space', `
      ${line('Imogen’s share', s.ratioOverride !== '' ? `${esc(s.ratioOverride)}% (override)` : `${pct(state.calc.shareI)} (by income)`)}
      ${line('Shared space, each', gbp(num(s.sharedSpace)))}
      <button class="btn small" data-action="settings-split">Edit</button>`)}
    ${card('Rounding', `
      ${line('Bills round up to', gbp(num(s.billRound, 5)))}
      ${line('Joint standing order rounds to', gbp(num(s.soRound, 10)))}
      ${line('Spaces round up to', gbp(num(s.spaceRound, 5)))}
      ${line('Ratio uses incomes to the nearest', gbp(num(s.ratioRound, 10)))}
      <button class="btn small" data-action="settings-rounding">Edit</button>`)}
    ${card('This device', `
      <div class="field"><label>Who uses it</label>${personSwitch(state.me, PEOPLE, 'set-me')}<p class="hint">My money and Records open on this person, and Home shows their figures.</p></div>
      <div class="field row"><label for="lock-toggle">Fingerprint lock</label><label class="switch"><input type="checkbox" id="lock-toggle" data-action="lock-toggle" ${lock.enabled() ? 'checked' : ''} ${lock.supported ? '' : 'disabled'}><span></span></label></div>
      <p class="hint">${lock.supported ? 'Asks for your fingerprint, face or Windows Hello PIN each time the app opens on this device.' : 'This device or browser does not offer a fingerprint check.'}</p>`)}
    ${docs.settingsCard()}
    ${store.demo ? card('Demo mode', `<p>You are trying the app with made-up data kept only in this browser.</p>
        <button class="btn small" data-action="demo-reset">Reset example data</button>
        <button class="btn small primary" data-action="demo-exit">Leave demo</button>`) :
      card('Your data', `
        <p>Everything is saved in a Google Sheet you can also open yourself.</p>
        ${sheetId ? `<a class="btn small" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit" target="_blank" rel="noopener">Open the Sheet</a>
        <button class="btn small" data-action="copy" data-value="${esc(link)}">Copy set-up link for the other phone</button>` : ''}
        <button class="btn small ghost" data-action="change-sheet">Use a different sheet</button>
        <button class="btn small ghost" data-action="sign-out">Sign out</button>`)}
    <p class="hint center">Home finance ${esc(CONFIG.appVersion)}</p>`;
}

/* ---------------- start-up screens ---------------- */

function screenUnconfigured() {
  return `<div class="welcome"><div class="logo">£</div><h1>Home finance</h1>
    <p>This copy of the app is not connected to Google yet. Follow SETUP.md in the repository to add the Google sign-in ID.</p>
    <button class="btn primary" data-action="demo-start">Try it with example data</button></div>`;
}
function screenSignedOut() {
  return `<div class="welcome"><div class="logo">£</div><h1>Home finance</h1>
    <p>Sign in with the Google account you use for the shared Drive.</p>
    <button class="btn primary big" data-action="sign-in">Sign in with Google</button>
    <button class="btn ghost" data-action="demo-start">Try it with example data</button></div>`;
}
function screenNoSheet() {
  return `<div class="welcome"><div class="logo">£</div><h1>Connect your data</h1>
    <p>Has one of you set the app up already? Paste the link to the data sheet, or open the set-up link they copied from Settings.</p>
    <form id="sheet-form" class="inline-form"><input name="link" placeholder="https://docs.google.com/spreadsheets/d/…" autocomplete="off"><button class="btn primary">Use this sheet</button></form>
    <div class="or">or, the first time only</div>
    <label class="check-label"><input type="checkbox" id="seed"> Start with example data I can edit</label>
    <button class="btn" data-action="create-sheet">Create a new data sheet</button>
    <button class="btn ghost" data-action="sign-out">Sign out</button></div>`;
}
function screenWho() {
  return `<div class="welcome"><div class="logo">£</div><h1>Who’s using this device?</h1>
    <p>The app will open on your own figures. You can change this in Settings.</p>
    ${PEOPLE.map((p) => `<button class="btn big who-btn ${p.toLowerCase()}" data-action="set-me" data-value="${p}">${p}</button>`).join('')}</div>`;
}
function screenError() {
  return `<div class="welcome"><div class="logo">!</div><h1>Could not load your data</h1><p>${esc(state.error)}</p>
    <button class="btn primary" data-action="retry">Try again</button>
    <button class="btn ghost" data-action="change-sheet">Use a different sheet</button>
    <button class="btn ghost" data-action="sign-out">Sign out</button></div>`;
}

/* ---------------- render ---------------- */

const TITLES = { home: 'Home', bills: 'Bills', money: 'My money', records: 'Records', options: 'Settings' };

function render() {
  const main = $('#main');
  const app = document.body;
  const loaded = state.phase === 'ready' && state.data;
  const ready = loaded && state.me;
  app.classList.toggle('no-nav', !ready);
  if (!ready) {
    main.innerHTML = loaded ? screenWho() : ({ unconfigured: screenUnconfigured, signedout: screenSignedOut, nosheet: screenNoSheet, error: screenError }[state.phase] || (() => '<div class="welcome"><div class="spinner"></div></div>'))();
    $('#title').textContent = 'Home finance';
    $('#signin-bar').hidden = true;
    return;
  }
  $('#title').textContent = TITLES[state.view];
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === state.view));
  $('#signin-bar').hidden = !state.needsSignIn || store.demo;
  $('#demo-badge').hidden = !store.demo;
  $('#demo-badge').style.display = store.demo ? '' : 'none';
  const page = { home: pageHome, bills: pageBills, money: pageMoney, records: pageRecords, options: pageSettings }[state.view];
  main.innerHTML = `<div class="page page-${state.view}">${page()}</div>`;
}

function route() {
  // A folder in Records has its own address (#records-<Drive folder id>), so the phone's Back button leaves it.
  const [, v, sub] = /^#?([a-z]*)-?(.*)$/.exec(location.hash) || [];
  const next = ROUTES.includes(v) ? v : 'home';
  state.folder = next === 'records' ? sub : '';
  if (state.folder) state.recTab = 'documents';
  if (next !== state.view && state.me) state.person = state.me; // each page opens on your own tab
  state.view = next;
  render();
  const page = $('.page');
  if (page && state.slide) page.classList.add(state.slide);
  state.slide = '';
  window.scrollTo(0, 0);
}

/* ---------------- actions ---------------- */

const byId = (list, id) => (state.data[list] || []).find((x) => String(x.id) === String(id));

const docs = makeDocs({ esc, gbp, fmtDate, toast, openForm, state, save, empty, card, line, handleError, render: () => render() });
const demoData = () => { const { docFolder, ...rows } = sampleDocuments(), d = sampleData(); return { ...d, ...rows, settings: { ...d.settings, docFolder } }; };

const actions = {
  ...docs.actions,
  'rec-tab': (el) => { state.recTab = el.dataset.value; if (state.folder) location.hash = '#records'; else render(); },
  'sign-in': signIn,
  retry: loadAll,
  'add-bill': () => billForm(null),
  'edit-bill': (el) => billForm(byId('bills', el.dataset.id)),
  'switch-person': (el) => { state.person = el.dataset.value; render(); },
  'set-me': (el) => { state.me = state.person = el.dataset.value; localStorage.setItem('hf-me', state.me); render(); },
  'add-outgoing': () => outgoingForm(null, state.person),
  'edit-outgoing': (el) => outgoingForm(byId('outgoings', el.dataset.id)),
  'add-space': () => spaceForm(null, state.person),
  'edit-space': (el) => spaceForm(byId('spaces', el.dataset.id)),
  'add-number': () => numberForm(null, state.person),
  'edit-number': (el) => numberForm(byId('numbers', el.dataset.id)),
  reveal: (el) => {
    const code = el.parentElement.querySelector('.secret');
    const shown = code.classList.toggle('shown');
    code.textContent = shown ? code.dataset.secret : '••••••';
    if (shown) setTimeout(() => { code.classList.remove('shown'); code.textContent = '••••••'; }, 30000);
  },
  copy: async (el) => {
    try { await navigator.clipboard.writeText(el.dataset.value); toast('Copied'); } catch { toast('Could not copy on this device', 'bad'); }
  },
  'add-address': () => addressForm(null),
  'edit-address': (el) => addressForm(byId('addresses', el.dataset.id)),
  'add-check': () => checklistForm(null),
  'edit-check': (el) => checklistForm(byId('checklist', el.dataset.id)),
  'toggle-check': (el) => {
    const item = byId('checklist', el.dataset.id);
    save(() => store.upsert('Checklist', { ...item, changed: !item.changed }), item.changed ? 'Unticked' : 'Ticked');
  },
  'untick-all': (el) => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to untick these'; return; }
    save(() => store.replaceAll('Checklist', state.data.checklist.map((c) => (forPerson(c, state.person) ? { ...c, changed: false } : c))), 'Unticked');
  },
  'settings-income': () => settingsForm('income'),
  'settings-split': () => settingsForm('split'),
  'settings-rounding': () => settingsForm('rounding'),
  'lock-toggle': async (el) => {
    try {
      if (el.checked) { await lock.enable(); toast('Fingerprint lock is on for this device', 'good'); } else { lock.disable(); toast('Fingerprint lock is off'); }
    } catch (e) { el.checked = false; toast(e.message || 'Could not set up the lock', 'bad'); }
  },
  'demo-start': () => {
    store.setDemo(true); docs.forget();
    if (!store.demoBackend.read()) store.demoBackend.seed(demoData());
    state.data = null; state.phase = 'loading'; loadAll();
  },
  'demo-reset': () => { store.demoBackend.seed(demoData()); loadAll(); toast('Example data reset'); },
  'demo-exit': () => { docs.forget(); store.setDemo(false); state.data = null; state.phase = 'loading'; location.hash = '#home'; loadAll(); },
  'sign-out': () => { auth.signOut(); docs.forget(); store.clearCache(); localStorage.removeItem('hf-me'); state.me = ''; state.data = null; state.numbersLoaded = false; state.phase = auth.configured() ? 'signedout' : 'unconfigured'; render(); },
  'change-sheet': () => { docs.forget(); store.sheet.clearId(); store.clearCache(); state.data = null; state.phase = auth.token() ? 'nosheet' : 'signedout'; render(); },
  'create-sheet': async (el) => {
    el.disabled = true; el.textContent = 'Creating…';
    try {
      if (!auth.token()) await auth.signIn('');
      await store.sheet.create('Home finance data', $('#seed').checked ? sampleData() : null);
      toast('Data sheet created in your Google Drive', 'good');
      await loadAll();
    } catch (e) { el.disabled = false; el.textContent = 'Create a new data sheet'; toast(e.message, 'bad'); }
  },
};

function sheetIdFrom(text) {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(text) || /[?&]sheet=([a-zA-Z0-9_-]{20,})/.exec(text) || /^([a-zA-Z0-9_-]{20,})$/.exec(text.trim());
  return m ? m[1] : null;
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (el && el.dataset.action !== 'lock-toggle') { ev.preventDefault(); actions[el.dataset.action] && actions[el.dataset.action](el); }
});

// Logos sit on top of the initials and only show once a real one has loaded.
// Google's "no icon found" picture is 16 pixels wide, so anything that small is dropped.
document.addEventListener('load', (ev) => {
  if (ev.target.matches && ev.target.matches('.bill-logo img')) {
    if (ev.target.naturalWidth > 16) ev.target.classList.add('ok'); else ev.target.remove();
  }
}, true);
document.addEventListener('error', (ev) => { if (ev.target.matches && ev.target.matches('.bill-logo img')) ev.target.remove(); }, true);

// Swipe left or right anywhere on a page to move to the next or previous section.
let swipe = null;
document.addEventListener('touchstart', (ev) => {
  const t = ev.touches[0];
  const blocked = ev.touches.length > 1 || $('#dialog').open || document.body.matches('.no-nav, .locked') || ev.target.closest('input, textarea, select, nav');
  // The outer edges belong to Android's own back gesture.
  swipe = blocked || t.clientX < 24 || t.clientX > innerWidth - 24 ? null : { x: t.clientX, y: t.clientY, at: ev.timeStamp };
}, { passive: true });
document.addEventListener('touchcancel', () => { swipe = null; });
document.addEventListener('touchend', (ev) => {
  if (!swipe) return;
  const t = ev.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, quick = ev.timeStamp - swipe.at < 800;
  swipe = null;
  if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const next = ROUTES[ROUTES.indexOf(state.view) + (dx < 0 ? 1 : -1)];
  if (!next) return;
  state.slide = dx < 0 ? 'from-right' : 'from-left';
  location.hash = '#' + next;
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-action="lock-toggle"]');
  if (el) actions['lock-toggle'](el);
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'calc') $('#calc-out').innerHTML = calcOut(num(ev.target.value));
});
document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'sheet-form') return;
  ev.preventDefault();
  const linkText = ev.target.elements.link.value.trim();
  if (!linkText) return toast('First time? Press “Create a new data sheet” below.', 'bad');
  const id = sheetIdFrom(linkText);
  if (!id) return toast('That does not look like a Google Sheets link.', 'bad');
  store.sheet.setId(id);
  state.phase = 'loading'; render();
  await loadAll();
});
$('#signin-bar button').addEventListener('click', signIn);
window.addEventListener('hashchange', route);

// Refresh when coming back to the app, so a change made on the other phone shows up.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.phase === 'ready' && (store.demo || auth.token()) && !$('#dialog').open) loadAll();
});

/* ---------------- updates ---------------- */

// A new version waits for any of these to finish, so nothing typed or being saved is lost.
const inUse = () => $('#dialog').open || state.busy > 0 || auth.signingIn() || document.body.classList.contains('locked')
  || !!(document.activeElement && document.activeElement.matches('main input'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(inUse); });

/* ---------------- start ---------------- */

(async function start() {
  const params = new URLSearchParams(location.search);
  if (params.get('sheet')) {
    store.sheet.setId(params.get('sheet'));
    store.setDemo(false);
    history.replaceState(null, '', location.pathname + location.hash);
  }
  if (params.get('demo') === '1') { store.setDemo(true); if (!store.demoBackend.read()) store.demoBackend.seed(demoData()); history.replaceState(null, '', location.pathname + location.hash); }
  if (store.demo && !store.demoBackend.read()) store.demoBackend.seed(demoData());
  route();
  await lock.gate();
  await loadAll();
  route();
  if (justUpdated()) toast(`Updated to version ${CONFIG.appVersion}`, 'good');
  checkForUpdate(inUse);
  if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* not allowed here */ } }
})();
