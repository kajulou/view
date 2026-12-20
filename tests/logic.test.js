import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/js/logic.js';

test('parseDecimal', () => {
  assert.equal(L.parseDecimal('1,5'), 1.5);
  assert.equal(L.parseDecimal('1.5'), 1.5);
  assert.equal(L.parseDecimal(' 2 '), 2);
  assert.equal(L.parseDecimal('1.234,5'), 1234.5);
  assert.equal(L.parseDecimal(''), null);
  assert.equal(L.parseDecimal('abc'), null);
  assert.equal(L.parseDecimal('1,2,3'), null);
});

test('format', () => {
  assert.equal(L.formatEUR(1234.5), '1.234,50 €');
  assert.equal(L.formatEUR(0), '0,00 €');
  assert.equal(L.formatNumber(1.5), '1,5');
  assert.equal(L.basisLabel('kg'), 'pro 100 g');
  assert.equal(L.basisLabel('l'), 'pro 100 ml');
  assert.equal(L.basisLabel('stk'), 'pro Stück');
  assert.equal(L.unitLabel('stk'), 'Stk');
  assert.equal(L.unitLabel('g'), 'g');
});

test('productValue', () => {
  assert.equal(L.productValue({ qty: 1.5, unit: 'kg', price: 0.09 }), 1.35);
  assert.equal(L.productValue({ qty: 2, unit: 'l', price: 0.11 }), 2.2);
  assert.equal(L.productValue({ qty: 250, unit: 'g', price: 0.92 }), 2.3);
  assert.equal(L.productValue({ qty: 2, unit: 'stk', price: 0.79 }), 1.58);
});

test('stockValue ignores archived', () => {
  const p = { qty: 2, unit: 'stk', price: 1 };
  assert.equal(L.stockValue([p, { ...p, archived: true }, p]), 4);
});

test('stepQty', () => {
  assert.equal(L.stepFor('g'), 0.1);
  assert.equal(L.stepFor('g', 3), 50);
  assert.equal(L.stepFor('l'), 0.01);
  assert.equal(L.stepFor('stk'), 1);
  assert.equal(L.stepFor('stk', 9), 10);
  assert.equal(L.stepQty(90, 'g', -1), 89.9);
  assert.equal(L.stepQty(88.8, 'g', -1, 1), 88);
  assert.equal(L.stepQty(88, 'g', -1, 1), 87);
  assert.equal(L.stepQty(88.8, 'g', 1, 2), 90);
  assert.equal(L.stepQty(0.005, 'kg', -1), 0);
  assert.equal(L.stepQty(1.5, 'kg', 1), 1.51);
  assert.equal(L.stepQty(0, 'stk', -1), 0);
  assert.equal(L.stepQty(3, 'stk', 1, 3), 10);
});

test('calcExpr', () => {
  assert.equal(L.calcExpr('2+3×4'), 14);
  assert.equal(L.calcExpr('10−4−3'), 3);
  assert.equal(L.calcExpr('12,5÷2'), 6.25);
  assert.equal(L.calcExpr('1÷0'), null);
  assert.equal(L.calcExpr('5+'), null);
  assert.equal(L.calcExpr('120−45,5'), 74.5);
  assert.equal(L.calcExpr(''), null);
  for (const bad of ['10-4', '2 3', '1,,2', '1,5,2', '×3', '2++3', ',5', '5,']) assert.equal(L.calcExpr(bad), null, bad);
  assert.equal(L.formatEUR(L.calcExpr('1−1,5+0,5')), '0,00 €');
});

test('dates and groupSum', () => {
  assert.equal(L.dayLabel(new Date(2026, 11, 18)), 'Freitag, 18.12.');
  assert.equal(L.shortDate(new Date(2026, 11, 8)), '08.12.');
  assert.equal(L.groupSum([{ amount: 1.1 }, { amount: 2.2 }]), 3.3);
});

test('longDate', () => {
  assert.equal(L.longDate(new Date(2026, 11, 20)), 'Sonntag, 20. Dezember');
});

test('lastPurchase', () => {
  const g = [{ id: 'a', createdAt: 1 }, { id: 'b', createdAt: 3, archived: true }, { id: 'c', createdAt: 2 }];
  const it = [{ groupId: 'a', amount: 5 }, { groupId: 'b', amount: 99 }, { groupId: 'c', amount: 1.5 }, { groupId: 'c', amount: 2 }];
  assert.equal(L.lastPurchase(g, it), 3.5);
  assert.equal(L.lastPurchase([{ id: 'b', createdAt: 3, archived: true }], it), null);
  assert.equal(L.lastPurchase([], []), null);
});

test('needsBackup', () => {
  const now = Date.UTC(2026, 11, 20), day = 864e5;
  assert.equal(L.needsBackup(undefined, 1, now), true);
  assert.equal(L.needsBackup(undefined, 0, now), false);
  assert.equal(L.needsBackup(new Date(now - 15 * day).toISOString(), 1, now), true);
  assert.equal(L.needsBackup(now - 13 * day, 1, now), false);
});

test('noteDateLabel', () => {
  const now = new Date(2026, 11, 20, 15).getTime();
  assert.equal(L.noteDateLabel(new Date(2026, 11, 20, 1).getTime(), now), 'Heute');
  assert.equal(L.noteDateLabel(new Date(2026, 11, 19, 23).getTime(), now), 'Gestern');
  assert.equal(L.noteDateLabel(new Date(2026, 11, 14).getTime(), now), '14.12.');
});

test('groupNotesByMonth', () => {
  const now = new Date(2026, 11, 20).getTime(), t = (y, m, d) => new Date(y, m, d).getTime();
  const notes = [
    { id: 'a', updatedAt: t(2026, 10, 3) }, { id: 'b', updatedAt: t(2026, 11, 2) }, { id: 'c', updatedAt: t(2026, 11, 14) },
    { id: 'd', updatedAt: t(2025, 11, 14) }, { id: 'p', updatedAt: t(2026, 11, 15), pinned: true }, { id: 'x', updatedAt: t(2026, 11, 16), archived: true },
  ];
  const g = L.groupNotesByMonth(notes, now);
  assert.deepEqual(g.map((x) => x.label), ['Dezember', 'November', 'Dezember 2025']);
  assert.deepEqual(g[0].notes.map((n) => n.id), ['c', 'b']);
});

test('valueFor', () => {
  assert.equal(L.valueFor('g', 250, 0.2), 0.5);
  assert.equal(L.valueFor('stk', 6, 0.23), 1.38);
  assert.equal(L.valueFor('kg', 0.5, 0.3), 1.5);
  assert.equal(L.valueFor('g', 100, undefined), 0);
});

test('amountLadder', () => {
  const l = L.amountLadder(250);
  assert.deepEqual(l.slice(0, 12), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 2]);
  assert.ok(l.includes(5) && l.includes(50) && l.includes(150));
  assert.equal(l.at(-1), 250);
  assert.equal(L.amountLadder(88.8).at(-1), 88.8);
  assert.equal(L.amountLadder(88.8).at(-2), 80);
  assert.deepEqual(L.amountLadder(0), [0]);
  assert.deepEqual(L.amountLadder(0.25), [0, 0.1, 0.2, 0.25]);
  assert.equal(L.amountLadder(3000).at(-1), 3000);
});

test('periodStart', () => {
  const now = new Date(2026, 11, 20, 15, 30).getTime();
  assert.equal(L.periodStart('heute', now), new Date(2026, 11, 20).getTime());
  assert.equal(L.periodStart('7', now), now - 7 * 86400000);
  assert.equal(L.periodStart('30', now), now - 30 * 86400000);
});

test('usageSummary', () => {
  const e = [
    { id: 'a', productId: 'p1', name: 'Mehl', unit: 'g', qty: 200, value: 0.4, myValue: 0.3, at: 300 },
    { id: 'b', productId: 'p1', name: 'Mehl', unit: 'g', qty: 150, value: 0.3, myValue: 0.25, at: 200 },
    { id: 'c', productId: 'p2', name: 'Eier', unit: 'stk', qty: 6, value: 1.38, myValue: 1.2, at: 250 },
    { id: 'd', productId: 'p2', name: 'Eier', unit: 'stk', qty: 2, value: 0.46, myValue: 0.4, at: 50 },
  ];
  const s = L.usageSummary(e, 100);
  assert.deepEqual(s.entries.map((x) => x.id), ['a', 'c', 'b']);
  assert.deepEqual(s.rows.map((r) => [r.name, r.qty, r.value, r.myValue]), [['Eier', 6, 1.38, 1.2], ['Mehl', 350, 0.7, 0.55]]);
  assert.equal(s.value, 2.08);
  assert.equal(s.myValue, 1.75);
  assert.equal(L.usageSummary([], 0).value, 0);
});
