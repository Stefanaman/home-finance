import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, latestOf, seriesOf, scansOf, unfiledOf, guessFromName, scanFileName, folderIdFrom, parseCsv, fileKind } from '../js/docs-data.js';

test('folder names decide what is asked for', () => {
  assert.deepEqual(kindOf('Driving Licences').sides, ['Front', 'Back']);
  assert.deepEqual(kindOf('Drivers Licenses').sides, ['Front', 'Back']);
  assert.equal(kindOf('TV licence').number, undefined);
  assert.equal(kindOf('Car Insurance').icon, 'car');
  assert.equal(kindOf('Home Insurance').icon, 'house');
  assert.equal(kindOf('Council Tax').next, 'Add next bill');
  assert.equal(kindOf('Bank Statements').date, 'Statement date');
  assert.equal(kindOf('Receipts and Warranties').end, 'Warranty ends');
  assert.equal(kindOf('Holiday').icon, 'folder');
});

const d = (id, title, issued, people = 'Both', folder = 'f') => ({ id, folder, title, people, issued });
test('newest of each series shows first, the rest are earlier', () => {
  const docs = [d('1', 'Gas', '2026-01-01'), d('2', 'gas ', '2026-03-01'), d('3', 'Water', '2025-01-01'), d('4', 'Gas', '2026-02-01', 'Stefan')];
  assert.deepEqual(new Set(latestOf(docs).map((x) => x.id)), new Set(['2', '3', '4']));
  assert.deepEqual(seriesOf(docs[0], docs).map((x) => x.id), ['2', '1']);
});

test('a replaced page shows its newest version and keeps the old one', () => {
  const s = (id, page, version) => ({ id, document: 'a', page, version, fileId: 'file' + id });
  const r = scansOf({ id: 'a' }, [s('1', 1, 1), s('2', 2, 1), s('3', 1, 2), { ...s('4', 1, 9), document: 'b' }]);
  assert.deepEqual(r.current.map((x) => x.id), ['3', '2']);
  assert.deepEqual(r.older.map((x) => x.id), ['1']);
});

test('files without details', () => {
  const files = [{ id: 'x', name: 'b10' }, { id: 'y', name: 'b2' }, { id: 'z', name: 'a' }];
  const scans = [{ document: 'a', fileId: 'z' }, { document: 'gone', fileId: 'x' }];
  assert.deepEqual(unfiledOf(files, scans, [{ id: 'a' }]).map((f) => f.id), ['y', 'x']);
});

test('details guessed from file names', () => {
  assert.deepEqual(guessFromName('Water bill 2024-03-09.pdf'), { title: 'Water bill', issued: '2024-03-09' });
  assert.deepEqual(guessFromName('09.03.2024_Water_bill.pdf'), { title: 'Water bill', issued: '2024-03-09' });
  assert.deepEqual(guessFromName('IMG_20240309.jpg'), { title: '', issued: '2024-03-09' });
  assert.deepEqual(guessFromName('scan003.pdf'), { title: '', issued: '' });
  assert.equal(guessFromName('Policy 2024-13-40.pdf').issued, '');
});

test('names for new files', () => {
  assert.equal(scanFileName({ people: 'Stefan', title: 'Driving licence', issued: '2024-07-09', expires: '2029-07-09' }, 'Front', 1, 'x.JPG'), 'Stefan_Driving licence_2024-07-09_2029-07-09_Front_v1.jpg');
  assert.equal(scanFileName({ people: 'Both', title: 'Gas/electric', issued: '2024-07-09' }, '', 2, 'a.pdf'), 'Joint_Gas electric_2024-07-09_v2.pdf');
});

test('folder links', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-012345';
  for (const t of [`https://drive.google.com/drive/folders/${id}?usp=sharing`, `https://drive.google.com/drive/u/0/folders/${id}`, `https://drive.google.com/open?id=${id}`, id]) assert.equal(folderIdFrom(t), id);
  assert.equal(folderIdFrom('Shared documents'), '');
});

test('csv', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""",2\r\n\r\n"two\nlines",'), [['a', 'b'], ['x, "y"', '2'], ['two\nlines', '']]);
  assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
  assert.equal(fileKind({ name: 'a.CSV', mime: 'application/vnd.ms-excel' }), 'csv');
});
