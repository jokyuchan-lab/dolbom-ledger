const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

test('4대보험 근로자 부담분 계산 (2026 요율, 10원 미만 버림)', () => {
  const r = C.calcPay({ base: 2500000, taxableAllowance: 0, nonTaxable: 200000, incomeTax: 31310 });
  assert.strictEqual(r.taxable, 2500000);
  assert.strictEqual(r.gross, 2700000);
  assert.strictEqual(r.pension, 118750);   // 2,500,000 × 4.75%
  assert.strictEqual(r.health, 89870);     // 2,500,000 × 3.595% = 89,875 → 89,870
  assert.strictEqual(r.ltc, 11800);        // 89,870 × 13.14% = 11,808 → 11,800
  assert.strictEqual(r.employment, 22500); // 0.9%
  assert.strictEqual(r.incomeTax, 31310);
  assert.strictEqual(r.localTax, 3130);
  assert.strictEqual(r.deductions, 118750 + 89870 + 11800 + 22500 + 31310 + 3130);
  assert.strictEqual(r.net, r.gross - r.deductions);
});

test('국민연금은 기준소득월액 상한·하한을 적용', () => {
  assert.strictEqual(C.calcPay({ base: 10000000 }).pension, C.floor10(6370000 * 0.0475));
  assert.strictEqual(C.calcPay({ base: 300000 }).pension, C.floor10(400000 * 0.0475));
});

test('보험 미가입자는 공제 없음', () => {
  const r = C.calcPay({ base: 1000000, insured: { pension: false, health: false, employment: false } });
  assert.strictEqual(r.pension + r.health + r.ltc + r.employment, 0);
  assert.strictEqual(r.net, 1000000);
});

test('사업주 부담분 = 연금+건강+요양+고용(1.15%)+산재', () => {
  const r = C.calcPay({ base: 2000000 });
  assert.strictEqual(r.employerDetail.employment, 23000);
  assert.strictEqual(r.employerDetail.industrial, 14000);
  assert.strictEqual(r.employerShare, r.pension + r.health + r.ltc + 23000 + 14000);
});

test('본인부담금 계산', () => {
  assert.strictEqual(C.calcCopay(1250000, 15), 187500);
  assert.strictEqual(C.calcCopay(1480005, 9), 133200);
});

const tx = [
  { date: '2027-01-05', kind: 'in', amount: 1000, accountId: 'I001', seq: 1 },
  { date: '2027-01-03', kind: 'out', amount: 300, accountId: 'O001', seq: 2 },
  { date: '2027-02-01', kind: 'out', amount: 200, accountId: 'O001', seq: 3 },
  { date: '2026-12-31', kind: 'in', amount: 50, accountId: 'I001', seq: 4 },
];

test('현금출납부: 날짜순 잔액과 기간 이월', () => {
  const cb = C.cashbook(tx, 500, '2027-01-01', '2027-01-31');
  assert.strictEqual(cb.opening, 550);
  assert.deepStrictEqual(cb.rows.map(r => r.balance), [250, 1250]);
  assert.strictEqual(cb.closing, 1250);
  assert.strictEqual(cb.income, 1000);
  assert.strictEqual(cb.expense, 300);
});

test('월별 합계와 과목별 합계', () => {
  const m = C.monthly(tx, 2027);
  assert.strictEqual(m[0].income, 1000);
  assert.strictEqual(m[1].expense, 200);
  assert.deepStrictEqual(C.sumByAccount(tx, '2027-01-01', '2027-12-31'), { I001: 1000, O001: 500 });
});

test('예산 대비 집행: 관·항·목 합계', () => {
  const accs = C.defaultAccounts();
  const g = accs.find(a => a.mok === '급여').id;
  const s = accs.find(a => a.mok === '제수당').id;
  const rep = C.budgetReport(accs, 'out', { [g]: 1000, [s]: 500 }, { [g]: 800 });
  const gwan = rep.rows.find(r => r.level === 'gwan' && r.name === '사무비');
  assert.strictEqual(gwan.budget, 1500);
  assert.strictEqual(gwan.actual, 800);
  assert.strictEqual(rep.rows.find(r => r.accountId === g).rate, 80);
  assert.strictEqual(rep.totals.diff, 700);
});

test('기본 계정과목 id는 겹치지 않음', () => {
  const ids = C.defaultAccounts().map(a => a.id);
  assert.strictEqual(new Set(ids).size, ids.length);
});

test('CSV: 쉼표·따옴표 처리와 수식 주입 방지', () => {
  assert.strictEqual(C.toCSV([['a,b', 'x"y', '=SUM(A1)', -1000]]), '"a,b","x""y",\'=SUM(A1),-1000');
});

test('금액 표시', () => {
  assert.strictEqual(C.won(1234567), '1,234,567');
  assert.strictEqual(C.won(-5000), '-5,000');
});
