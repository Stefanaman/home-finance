// All money logic lives here, so nothing has to be fixed in spreadsheet formulas.
// Pure functions only: no DOM, no network. Tested by tests/calc.test.mjs.

const EPS = 1e-9;

export const PEOPLE = ['Stefan', 'Imogen'];

export function num(v, fallback = 0) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(String(v).replace(/[£,\s]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export const ceilTo = (x, step) => (step > 0 ? Math.ceil(x / step - EPS) * step : x);
export const floorTo = (x, step) => (step > 0 ? Math.floor(x / step + EPS) * step : x);

// Evaluates a small sum such as "2*8*3" or "50 + 2x15". Only numbers, + - * / x × ( ) are allowed.
export function evalCost(expr) {
  if (expr === null || expr === undefined) return 0;
  const s = String(expr).replace(/£|,/g, '').replace(/[x×]/gi, '*').replace(/÷/g, '/').trim();
  if (s === '') return 0;
  if (!/^[\d.\s+\-*/()]+$/.test(s)) return NaN;
  let i = 0;
  const peek = () => s[i];
  const skip = () => { while (s[i] === ' ') i++; };
  function factor() {
    skip();
    if (peek() === '(') { i++; const v = expr_(); skip(); if (peek() !== ')') throw 0; i++; return v; }
    if (peek() === '-') { i++; return -factor(); }
    const m = /^\d*\.?\d+/.exec(s.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return Number(m[0]);
  }
  function term() {
    let v = factor();
    for (;;) { skip(); const c = peek(); if (c === '*') { i++; v *= factor(); } else if (c === '/') { i++; v /= factor(); } else return v; }
  }
  function expr_() {
    let v = term();
    for (;;) { skip(); const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; }
  }
  try {
    const v = expr_(); skip();
    return i === s.length && Number.isFinite(v) ? v : NaN;
  } catch { return NaN; }
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Days of the month are kept in 1..28. Anything past the 28th wraps round to the start of the month.
export const wrapDay = (d) => ((d - 1) % 28) + 1;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function shareOfImogen(settings) {
  const o = settings.ratioOverride;
  if (o !== '' && o !== null && o !== undefined && Number.isFinite(Number(o))) return Number(o) / 100;
  const i = num(settings.incomeImogen), s = num(settings.incomeStefan);
  return i + s > 0 ? i / (i + s) : 0.5;
}

export function ratioText(settings) {
  const o = settings.ratioOverride;
  if (o !== '' && o !== null && o !== undefined) return 'N/A (override)';
  const step = num(settings.ratioRound, 10) || 1;
  const i = Math.round(num(settings.incomeImogen) / step) * step;
  const s = Math.round(num(settings.incomeStefan) / step) * step;
  if (!i || !s) return '–';
  const g = gcd(i, s);
  const a = i / g, b = s / g;
  if (a <= 20 && b <= 20) return `${a}:${b}`;
  // Incomes without a round common divisor (e.g. 199:400) are shown as 1:x instead.
  return a <= b ? `1:${(b / a).toFixed(2)}` : `${(a / b).toFixed(2)}:1`;
}

export const FREQ = { monthly: 1, quarterly: 3, annual: 12 };

// Accepts the app's own values and the workbook's (blank = 50/50, Yes = by income, OR = fixed).
export function normSplit(v) {
  const x = String(v ?? '').trim().toLowerCase();
  if (['income', 'yes', 'y', 'proportional', 'by income'].includes(x)) return 'income';
  if (['fixed', 'or', 'override'].includes(x)) return 'fixed';
  return 'equal';
}
export function normFreq(v) {
  const x = String(v ?? '').trim().toLowerCase();
  if (x.startsWith('q')) return 'quarterly';
  if (x.startsWith('a') || x.startsWith('y')) return 'annual';
  return 'monthly';
}

// Dates may be typed in the app (YYYY-MM-DD) or straight into the Sheet (a serial number, or DD/MM/YYYY as text).
export function isoDate(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const uk = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(String(v).trim());
  if (uk) return `${uk[3]}-${uk[2].padStart(2, '0')}-${uk[1].padStart(2, '0')}`;
  return String(v).trim().slice(0, 10);
}

const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// The end date is the last day something is paid, so it still counts on that day.
// Text that is not a date never ends anything.
export function hasEnded(row, today = new Date()) {
  const end = isoDate(row.endDate);
  return /^\d{4}-\d{2}-\d{2}$/.test(end) && end < localIso(today);
}

export function billRow(input, settings, shareI) {
  const bill = { ...input, split: normSplit(input.split), frequency: normFreq(input.frequency) };
  const months = FREQ[bill.frequency] || 1;
  const monthly = num(bill.amount) / months;
  const toPay = ceilTo(monthly, num(settings.billRound, 5));
  let imogen;
  if (bill.split === 'fixed') imogen = num(bill.imogenFixed);
  else if (bill.split === 'income') imogen = floorTo(toPay * shareI, 1);
  else imogen = floorTo(toPay / 2, 1);
  imogen = Math.min(Math.max(imogen, 0), toPay);
  return { ...bill, monthly, toPay, imogen, stefan: toPay - imogen };
}

export function compute(data, today = new Date()) {
  const st = data.settings || {};
  const shareI = shareOfImogen(st);
  const allBills = (data.bills || []).map((b) => billRow(b, st, shareI))
    .sort((a, b) => num(a.dueDay, 99) - num(b.dueDay, 99) || String(a.name).localeCompare(b.name));
  const bills = allBills.filter((b) => !hasEnded(b, today));
  const endedBills = allBills.filter((b) => hasEnded(b, today));
  const sum = (arr, k) => arr.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const billTotals = {
    raw: sum(bills, 'monthly'),
    toPay: sum(bills, 'toPay'),
    imogen: sum(bills, 'imogen'),
    stefan: sum(bills, 'stefan'),
    space: sum(bills.filter((b) => truthy(b.space)), 'toPay'),
  };
  billTotals.excess = billTotals.toPay - billTotals.raw;

  const soStep = num(st.soRound, 10);
  const jointSO = {
    stefan: ceilTo(billTotals.stefan, soStep),
    imogen: floorTo(billTotals.imogen, soStep),
  };
  jointSO.total = jointSO.stefan + jointSO.imogen;

  const shared = num(st.sharedSpace);
  const spaceStep = num(st.spaceRound, 5);
  const people = {};
  for (const p of PEOPLE) {
    const key = p.toLowerCase();
    const income = num(st['income' + p]);
    const payDay = num(st['payDay' + p], 28) || 28;
    const soDay = wrapDay(payDay + 1);
    const spaceDay = wrapDay(soDay + 3);
    const mine = (data.outgoings || []).filter((o) => o.person === p);
    const outgoings = mine.filter((o) => !hasEnded(o, today));
    const endedOutgoings = mine.filter((o) => hasEnded(o, today));
    const spaces = (data.spaces || []).filter((s) => s.person === p).map((s) => {
      const cost = evalCost(s.cost);
      return { ...s, costValue: cost, roundup: Number.isFinite(cost) ? ceilTo(cost, spaceStep) : 0 };
    }).sort((a, b) => (isBuffer(a) - isBuffer(b)) || String(a.name).localeCompare(b.name));
    const fixedTotal = sum(outgoings.map((o) => ({ v: num(o.amount) })), 'v');
    const spendTotal = sum(spaces, 'roundup');
    const billsShare = jointSO[key];
    const totalOut = billsShare + shared + fixedTotal + spendTotal;
    people[p] = {
      income, payDay, soDay, spaceDay, outgoings, endedOutgoings, spaces,
      billsShare, shared, fixedTotal, spendTotal, totalOut,
      remaining: income - totalOut,
    };
  }

  const calc = num(st.calcAmount);
  const calculator = { amount: calc, imogen: round2(calc * shareI), stefan: round2(calc - round2(calc * shareI)) };

  return { shareI, ratio: ratioText(st), bills, endedBills, billTotals, jointSO, people, calculator };
}

export const isBuffer = (s) => /^other\b/i.test(String(s.name || '')) ? 1 : 0;
export const truthy = (v) => v === true || /^(yes|true|y|1)$/i.test(String(v ?? '').trim());
const round2 = (x) => Math.round(x * 100) / 100;

// Whole years and months between two ISO dates (date out defaults to today).
export function monthsBetween(dateIn, dateOut, today = new Date()) {
  if (!dateIn) return 0;
  const a = new Date(dateIn), b = dateOut ? new Date(dateOut) : today;
  if (isNaN(a) || isNaN(b) || b < a) return 0;
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return Math.max(m, 0);
}

export const ym = (m) => `${Math.floor(m / 12)}y ${m % 12}m`;

export function addressTotals(addresses, person, today) {
  const mine = (addresses || []).filter((a) => a.people === 'Both' || a.people === person);
  return mine.reduce((t, a) => t + monthsBetween(a.dateIn, a.dateOut, today), 0);
}
