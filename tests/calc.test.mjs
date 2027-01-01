// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compute, evalCost, ceilTo, floorTo, wrapDay, ratioText, billRow, monthsBetween, ordinal, hasEnded, isoDate } from '../js/calc.js';
import { knownDomain, domainOf, logoUrl } from '../js/logos.js';

const settings = { incomeStefan: 4000, incomeImogen: 2000, payDayStefan: 28, payDayImogen: 20, ratioOverride: '', sharedSpace: 300, billRound: 5, soRound: 10, spaceRound: 5, ratioRound: 10 };

test('rounding', () => {
  assert.equal(ceilTo(55, 5), 55);
  assert.equal(ceilTo(55.01, 5), 60);
  assert.equal(floorTo(37.5, 1), 37);
});

test('cost sums', () => {
  assert.equal(evalCost('2*8*3'), 48);
  assert.equal(evalCost('2 x 8 x 3'), 48);
  assert.equal(evalCost('£50 + 2×15'), 80);
  assert.ok(Number.isNaN(evalCost('alert(1)')));
  assert.equal(evalCost(''), 0);
});

test('dates wrap past the 28th', () => {
  assert.equal(wrapDay(28 + 1), 1);
  assert.equal(wrapDay(20 + 1), 21);
  assert.equal(wrapDay(1 + 3), 4);
  assert.equal(wrapDay(27 + 3), 2);
  assert.equal(ordinal(1), '1st'); assert.equal(ordinal(22), '22nd'); assert.equal(ordinal(13), '13th');
});

test('ratio', () => {
  assert.equal(ratioText(settings), '1:2');
  assert.equal(ratioText({ ...settings, incomeImogen: 1990 }), '1:2.01');
  assert.equal(ratioText({ ...settings, ratioOverride: 40 }), 'N/A (override)');
});

test('bill splits', () => {
  const share = 1 / 3;
  const b = billRow({ amount: 112, frequency: 'monthly', split: 'equal' }, settings, share);
  assert.deepEqual([b.toPay, b.imogen, b.stefan], [115, 57, 58]); // odd pound to Stefan
  const p = billRow({ amount: 160, frequency: 'monthly', split: 'income' }, settings, share);
  assert.deepEqual([p.toPay, p.imogen, p.stefan], [160, 53, 107]);
  const f = billRow({ amount: 33, frequency: 'monthly', split: 'fixed', imogenFixed: 20 }, settings, share);
  assert.deepEqual([f.toPay, f.imogen, f.stefan], [35, 20, 15]);
  const a = billRow({ amount: 120, frequency: 'annual', split: 'equal' }, settings, share);
  assert.deepEqual([a.monthly, a.toPay], [10, 10]);
  const q = billRow({ amount: 120, frequency: 'quarterly', split: 'equal' }, settings, share);
  assert.equal(q.toPay, 40);
});

test('whole plan', () => {
  const c = compute({
    settings,
    bills: [{ amount: 112, frequency: 'monthly', split: 'equal', space: 'Yes' }, { amount: 160, split: 'income', space: 'No' }],
    outgoings: [{ person: 'Stefan', amount: 45 }],
    spaces: [{ person: 'Stefan', name: 'Other (non-space)', cost: '100' }, { person: 'Stefan', name: 'Eating out', cost: '2*8*3' }],
  });
  assert.equal(c.billTotals.toPay, 275);
  assert.equal(c.billTotals.space, 115);
  assert.deepEqual([c.jointSO.stefan, c.jointSO.imogen], [170, 110]); // 165 up, 110 down
  const s = c.people.Stefan;
  assert.equal(s.soDay, 1); assert.equal(s.spaceDay, 4);
  assert.equal(s.spendTotal, 150);
  assert.equal(s.spaces[1].name, 'Other (non-space)'); // buffer always last
  assert.equal(s.remaining, 4000 - 170 - 300 - 45 - 150);
  assert.equal(c.people.Imogen.soDay, 21);
});

test('address months', () => {
  assert.equal(monthsBetween('2022-10-10', '2023-10-10'), 12);
  assert.equal(monthsBetween('2022-10-10', '2023-10-09'), 11);
});

test('workbook values are understood', () => {
  const share = 1 / 3;
  assert.equal(billRow({ amount: 160, split: 'Yes' }, settings, share).imogen, 53);
  assert.equal(billRow({ amount: 33, split: 'OR', imogenFixed: 20 }, settings, share).imogen, 20);
  assert.equal(billRow({ amount: 120, frequency: 'Annual', split: '' }, settings, share).toPay, 10);
});

test('end dates', () => {
  const today = new Date(2027, 5, 30, 12);
  assert.equal(hasEnded({ endDate: '2027-06-30' }, today), false); // still counts on its last day
  assert.equal(hasEnded({ endDate: '2027-06-29' }, today), true);
  assert.equal(hasEnded({ endDate: '' }, today), false);
  assert.equal(hasEnded({}, today), false); // rows from a sheet without the column
  assert.equal(hasEnded({ endDate: 'Oct, TBC' }, today), false);
  assert.equal(isoDate('1/6/2027'), '2027-06-01');
  assert.equal(isoDate(46539), '2027-06-01'); // a real date cell in Sheets
  const c = compute({
    settings,
    bills: [{ name: 'A', amount: 100, endDate: '2027-06-29' }, { name: 'B', amount: 50, endDate: '2027-07-01' }],
    outgoings: [{ person: 'Stefan', amount: 45, endDate: '2027-01-01' }, { person: 'Stefan', amount: 10 }],
  }, today);
  assert.equal(c.billTotals.toPay, 50);
  assert.deepEqual(c.endedBills.map((b) => b.name), ['A']);
  assert.equal(c.people.Stefan.fixedTotal, 10);
  assert.equal(c.people.Stefan.endedOutgoings.length, 1);
});

test('supplier logos', () => {
  assert.equal(knownDomain('Tesco Mobile Ltd'), 'tescomobile.com');
  assert.equal(knownDomain('Sainsbury’s'), 'about.sainsburys.co.uk');
  assert.equal(knownDomain('E.ON Next'), 'eonnext.com');
  assert.equal(knownDomain('Green Fees Ltd'), ''); // "ee" only matches as a whole word
  assert.equal(domainOf('https://www.example.co.uk/login?x=1'), 'example.co.uk');
  assert.equal(domainOf('not a site'), '');
  assert.match(logoUrl({ supplier: 'Town Council', website: 'example.gov.uk' }), /domain=example\.gov\.uk/);
  assert.equal(logoUrl({ supplier: 'Town Council', logo: 'javascript:alert(1)' }), '');
});

test('short names, councils and car makers', () => {
  for (const [name, site] of [
    ['Anglian', 'anglianwater.co.uk'], ['Thames', 'thameswater.co.uk'], ['Toyota', 'toyota.co.uk'],
    ['West Suffolk', 'westsuffolk.gov.uk'], ['Leeds City Council', 'leeds.gov.uk'], ['City of York Council', 'york.gov.uk'],
    ['London Borough of Camden', 'camden.gov.uk'], ['Oxford Council Tax', 'oxford.gov.uk'],
  ]) assert.equal(knownDomain(name), site, name);
  assert.equal(knownDomain('Thames Valley Gardening'), ''); // short water company names must be the whole name
  assert.equal(knownDomain('York Plumbing'), '');
  assert.match(logoUrl({ supplier: 'Someone else', name: 'Toyota' }), /toyota/); // the bill name is the second choice
});
