const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

test('세목 코드에서 관·항·목 이름을 찾는다', () => {
  const i = C.semokInfo('401010201');
  assert.equal(i.kind, 'in');
  assert.equal(i.name, '본인부담금수입');
  assert.equal(i.mok, '112');
  assert.equal(i.mokName, '본인부담금수입');
  const o = C.semokInfo('501030301');
  assert.equal(o.kind, 'out');
  assert.equal(o.hangName, '운영비');
  assert.equal(o.mokName, '공공요금 및 각종 제세공과금');
  assert.equal(C.semokInfo('410010201').mok, '1012');
});

test('모든 세목이 관·항·목 이름을 가진다', () => {
  ['in', 'out'].forEach(k => C.semoks(k).forEach(s => {
    if (/^(412|511)000001$/.test(s.code)) return;
    assert.ok(s.gwanName && s.hangName && s.mokName, s.code + ' 이름 누락');
  }));
});

test('시급제 급여: 서비스 시급 × 시간 + 주휴·연차, 4대보험 공제', () => {
  const pay = { type: '시급', baseWage: 10700, careWage: 13460, weeklyPerHour: 0, annualPerHour: 0, ins: { pension: true, health: true, employment: true } };
  const r = C.calcSalary(pay, { total: 100, care: 100 }, {}, C.DEFAULT_RATES, { age: 50 });
  assert.equal(r.basic, 1346000);
  assert.equal(r.taxable, 1346000);
  assert.equal(r.pension, C.floor10(1346000 * 0.0475));
  assert.equal(r.health, C.floor10(1346000 * 0.03595));
  assert.equal(r.ltc, C.floor10(r.health * 0.1314));
  assert.equal(r.employment, C.floor10(1346000 * 0.009));
  assert.equal(r.net, r.gross - r.deductions);
});

test('주휴·연차 수당은 포괄이면 따로 붙지 않는다', () => {
  const base = { type: '시급', baseWage: 10700, weeklyPerHour: 2140, annualPerHour: 615, ins: {} };
  const a = C.calcSalary(base, { total: 10 }, {}, C.DEFAULT_RATES);
  assert.equal(a.weekly, 21400); assert.equal(a.annual, 6150);
  const b = C.calcSalary(Object.assign({}, base, { allowanceMode: '포괄' }), { total: 10 }, {}, C.DEFAULT_RATES);
  assert.equal(b.weekly, 0); assert.equal(b.annual, 0);
});

test('60세 이상은 국민연금 공제 없음, 비과세 식대는 보험료에서 빠진다', () => {
  const pay = { type: '월급', baseWage: 2236300, meal: 200000, ins: { pension: true, health: true, employment: true } };
  const r = C.calcSalary(pay, {}, {}, C.DEFAULT_RATES, { age: 61 });
  assert.equal(r.pension, 0);
  assert.equal(r.nonTaxable, 200000);
  assert.equal(r.health, C.floor10(2236300 * 0.03595));
  assert.equal(r.gross, 2436300);
});

test('국민연금 기준소득월액 하한 적용', () => {
  const r = C.calcSalary({ type: '월급', baseWage: 300000, ins: { pension: true } }, {}, {}, C.DEFAULT_RATES, { age: 40 });
  assert.equal(r.pension, C.floor10(400000 * 0.0475));
});

test('퇴직금: 1년 미만은 0, 1년 이상은 평균임금 × 30 × 재직일/365', () => {
  assert.equal(C.calcSeverance('2025-01-01', '2025-06-30', [2000000, 2000000, 2000000], 92).amount, 0);
  const r = C.calcSeverance('2024-01-01', '2025-12-31', [3000000, 3000000, 3000000], 92);
  assert.equal(r.days, 731);
  assert.equal(r.amount, Math.floor(9000000 / 92 * 30 * 731 / 365));
});

test('본인부담금은 10원 미만 버림', () => {
  assert.equal(C.calcCopay(1234567, 15), 185180);
});

test('현금출납부: 기간 전 거래는 이월, 잔액 누계', () => {
  const tx = [
    { date: '2026-01-31', kind: 'in', amount: 1000, seq: 1 },
    { date: '2026-02-01', kind: 'in', amount: 500, seq: 2 },
    { date: '2026-02-02', kind: 'out', amount: 200, seq: 3 }
  ];
  const b = C.cashbook(tx, 10000, '2026-02-01', '2026-02-28');
  assert.equal(b.opening, 11000);
  assert.equal(b.rows.length, 2);
  assert.equal(b.closing, 11300);
});

test('결산서: 세목 실적이 목·항·관으로 합쳐진다', () => {
  const s = C.settlement('out', { 111: 5000000 }, { '501010101': 3000000, '501010102': 1000000, '501030301': 50000 });
  const mok = s.rows.find(r => r.level === 'mok' && r.code === '111');
  assert.equal(mok.actual, 4000000);
  assert.equal(mok.diff, 1000000);
  assert.equal(s.totals.actual, 4050000);
  const gwan = s.rows.find(r => r.level === 'gwan' && r.code === 1 || r.level === 'gwan' && r.code === '1');
  assert.equal(gwan.actual, 4050000);
});

test('유사세목 자동 분류', () => {
  const rules = [{ kind: 'out', semok: '501030301', keywords: ['한국전력'] }];
  assert.equal(C.classify('한국전력공사 1월', 'out', rules), '501030301');
  assert.equal(C.classify('한국전력공사', 'in', rules), '');
});

test('CSV: 쉼표·따옴표 처리, 수식 주입 방지', () => {
  assert.equal(C.toCSV([['a,b', 'x"y', '=SUM(A1)', '-1,000']]), '"a,b","x""y",\'=SUM(A1),"-1,000"');
});

test('엑셀 표: 머리글 줄을 찾아 객체로', () => {
  const t = C.tableToObjects([['은행 거래내역'], ['거래일시', '입금액', '출금액', '잔액'], ['2026.01.05', '1,000', '', '5,000']], ['거래일', '입금', '출금']);
  assert.equal(t.rows.length, 1);
  assert.equal(C.normDate(C.pick(t.rows[0], ['거래일시'])), '2026-01-05');
});

test('날짜 정리: 엑셀 일련번호와 여러 모양', () => {
  assert.equal(C.normDate(46027), '2026-01-05');
  assert.equal(C.normDate('2026년 3월 7일'), '2026-03-07');
  assert.equal(C.normDate('20260307'), '2026-03-07');
});

test('주민번호: 나이 계산과 가리기', () => {
  assert.equal(C.ageFromRrn('6001011234567', '2026-01-01'), 66);
  assert.equal(C.ageFromRrn('6006151234567', '2026-06-14'), 65);
  assert.equal(C.maskRrn('600101-1234567'), '600101-1******');
});

test('시간 정리: 엑셀 날짜+시간 숫자에서 시간만', () => {
  assert.equal(C.normTime(46024 + 0.5), '12:00');
  assert.equal(C.normTime(46024), '');
  assert.equal(C.normTime('2026/12/04 14:22:10'), '14:22:10');
});

test('세목 글자 → 세목코드 (실버원 엑셀 옮기기)', () => {
  assert.equal(C.semokFromText('급여(직접비)', 'out'), '501010101');
  assert.equal(C.semokFromText('[501030301] 공공요금 및 각종 제세공과금', 'out'), '501030301');
  assert.equal(C.semokFromText('사무비 > 인건비 > 급여 > 급여(간접비)', 'out'), '501010102');
  assert.equal(C.semokFromText('장기요양급여수입(인건비비율 반영)', 'in'), '406010101');
  assert.equal(C.semokFromText('없는세목', 'out'), '');
});

test('본인부담 글자 → 구분', () => {
  assert.equal(C.copayTypeFromText('감경(9%)'), '감경(9%)');
  assert.equal(C.copayTypeFromText('15%'), '일반(15%)');
  assert.equal(C.copayTypeFromText('기초'), '기초(0%)');
  assert.equal(C.copayTypeFromText('의료 7.5'), '의료(7.5%)');
});

test('이월금은 결산에는 들어가고 통장 잔액에는 안 들어간다', () => {
  const tx = [
    { date: '2026-01-01', kind: 'in', amount: 27653365, semok: '409010101', seq: 1 },
    { date: '2026-01-05', kind: 'in', amount: 1000, semok: '401010201', seq: 2 },
    { date: '2026-01-06', kind: 'out', amount: 300, semok: '501030301', seq: 3 }
  ];
  const b = C.cashbook(tx, 27653365, '2026-01-01', '2026-12-31');
  assert.equal(b.closing, 27653365 + 700);
  assert.equal(b.rows.length, 2);
  assert.equal(C.sumBySemok(tx)['409010101'], 27653365);
  assert.equal(C.cashDelta(tx[0]), 0);
});

test('세목 추천: 지난 장부의 적요로 세목을 맞힌다', () => {
  const tx = [];
  for (let i = 0; i < 5; i++) {
    tx.push({ kind: 'out', desc: '한전 전기요금 ' + (i + 1) + '월', amount: 300000 + i, semok: '501030301' });
    tx.push({ kind: 'out', desc: '쿠팡 기저귀', amount: 50000, semok: '503010201' });
    tx.push({ kind: 'out', desc: '새롬주유소', amount: 70000, semok: '501030501' });
    tx.push({ kind: 'in', desc: '본인부담금 ' + i, amount: 100000, semok: '401010201' });
  }
  tx.push({ kind: 'in', desc: '이월', amount: 1, semok: '409010101' }); // 이월금은 배우지 않음
  const m = C.trainGuesser(tx);
  assert.equal(C.guessSemok(m, { kind: 'out', desc: '한전 전기요금 12월', amount: 1 }).semok, '501030301');
  assert.equal(C.guessSemok(m, { kind: 'out', desc: '새롬주유소', amount: 1 }).semok, '501030501');
  const g = C.guessSemok(m, { kind: 'in', desc: '본인부담금 9', amount: 1 });
  assert.equal(g.semok, '401010201');
  assert.ok(g.conf > 0.9);
  assert.equal(C.guessSemok(C.trainGuesser([]), { kind: 'out', desc: 'x' }), null);
});

test('세목 추천 시험: 각 달 이전 장부로만 배워 맞혀 본다', () => {
  const tx = [];
  ['2026-01', '2026-02', '2026-03'].forEach(m => {
    tx.push({ date: m + '-05', kind: 'out', desc: '새롬주유소', amount: 50000, semok: '501030501' });
    tx.push({ date: m + '-06', kind: 'out', desc: '한전 전기요금', amount: 300000, semok: '501030301' });
  });
  const r = C.backtestGuesser(tx, '2026-01');
  assert.deepEqual(r.months.map(m => m.month), ['2026-02', '2026-03']); // 1월은 배울 게 없어 건너뜀
  assert.equal(r.n, 4);
  assert.equal(r.ok, 4);
});

test('케어포 수납대장: 금액·이름이 맞는 입금을 본인부담금 + 식재료비로 나눈다', () => {
  const pays = [
    { date: '2026.12.14', name: '홍길동', total: 330030, copay: 217530, meal: 112500 },
    { date: '2026.12.14', name: '김영희', total: 31500, copay: 0, meal: 31500 }
  ];
  const f = C.findPay({ kind: 'in', date: '2026-12-10', amount: 330030, desc: '홍길동' }, pays);
  assert.equal(f.pay.name, '홍길동');
  assert.ok(f.named);
  assert.deepEqual(C.paySplit(f.pay), [{ semok: '401010201', amount: 217530 }, { semok: '401010301', amount: 112500 }]);
  assert.deepEqual(C.paySplit(pays[1]), [{ semok: '401010301', amount: 31500 }]);
  assert.equal(C.findPay({ kind: 'in', date: '2026-12-10', amount: 1, desc: '홍길동' }, pays), null);
  assert.equal(C.findPay({ kind: 'out', date: '2026-12-10', amount: 330030, desc: '홍길동' }, pays), null);
  const hist = [
    { kind: 'in', date: '2026-12-10', bankbookId: 'b', desc: '홍길동 본인부담금', amount: 217530, semok: '401010201' },
    { kind: 'in', date: '2026-12-10', bankbookId: 'b', desc: '홍길동 식재료비', amount: 112500, semok: '401010301' }
  ];
  assert.deepEqual(C.backtestPaySplit(hist, pays), { n: 1, found: 1, same: 1 });
});

test('희망이음 결의서: 날짜 × 통장 × 수입/지출로 묶고 지출이 먼저', () => {
  const tx = [
    { date: '2026-10-30', kind: 'out', bankbookId: 'a', amount: 25600, semok: '503010101' },
    { date: '2026-10-30', kind: 'out', bankbookId: 'a', amount: 1125000, semok: '501030701' },
    { date: '2026-10-30', kind: 'in', bankbookId: 'a', amount: 318000, semok: '401010301' },
    { date: '2026-10-30', kind: 'out', bankbookId: 'b', amount: 350200, semok: '501010101' },
    { date: '2026-10-31', kind: 'out', bankbookId: 'a', amount: 1, semok: '501030201' },
    { date: '2026-01-01', kind: 'in', bankbookId: 'a', amount: 9, semok: '409010101' } // 이월금은 결의서 아님
  ];
  const v = C.hopeVouchers(tx, '2026-01-01', '2026-10-30');
  assert.deepEqual(v.map(x => [x.date, x.bankbookId, x.kind, x.lines.length, x.total]), [
    ['2026-10-30', 'a', 'out', 2, 1150600], ['2026-10-30', 'a', 'in', 1, 318000], ['2026-10-30', 'b', 'out', 1, 350200]
  ]);
});

test('희망이음 지출과 장부 맞추기 → 세목·상대계정 배우기', () => {
  const tx = [];
  ['2026-08', '2026-09', '2026-10'].forEach((m, i) => {
    tx.push({ date: m + '-05', kind: 'out', desc: '이마트 식재료비', amount: 100000 + i, semok: '503010101' });
    tx.push({ date: m + '-06', kind: 'out', desc: '직원 식대', amount: 200000 + i, semok: '503010101' });
  });
  const rows = tx.map(t => ({ date: t.date, amount: t.amount, desc: t.desc, semok: /직원/.test(t.desc) ? '생계비(직원)' : '생계비(이용자)', contra: '식재료비수입' }));
  const m = C.matchHope(tx, rows);
  assert.deepEqual(m, { n: 6, matched: 6 });
  assert.equal(tx[1].hope.semok, '생계비(직원)');
  const model = C.trainHope(tx);
  const g = C.guessHope(model, { kind: 'out', desc: '직원 식대', amount: 200009, semok: '503010101' });
  assert.equal(g.semok, '생계비(직원)');
  assert.equal(g.contra, '식재료비수입');
  // 배운 게 없으면 앱 세목 이름 + 기본 상대계정
  const b = C.guessHope({}, { kind: 'out', semok: '501030501', desc: '주유' });
  assert.deepEqual([b.semok, b.contra, b.sure], ['차량비', C.HOPE_CONTRA_BASE, false]);
  assert.equal(C.guessHope({}, { kind: 'in', semok: '401010201' }).contra, '');
  const r = C.backtestHope(tx, '');
  assert.equal(r.n, 6); // 8월은 배운 게 없어 기본값으로 맞혀 봄
  assert.equal(r.both, 5); // 8월 이용자 식재료비는 기본값(생계비(이용자))으로도 맞음
});

test('통장 사이 이체: 같은 날 같은 금액, 다른 통장끼리 짝짓고 희망이음 입력표에서 뺀다', () => {
  const tx = [
    { id: 1, date: '2026-11-24', kind: 'out', bankbookId: 'a', amount: 350200 },
    { id: 2, date: '2026-11-24', kind: 'in', bankbookId: 'b', amount: 350200 },
    { id: 3, date: '2026-11-24', kind: 'in', bankbookId: 'a', amount: 350200 }, // 같은 통장은 이체 아님
    { id: 4, date: '2026-11-24', kind: 'out', bankbookId: 'a', amount: 5000, semok: '501030201' }, // 세목 정해진 지출은 안 봄
    { id: 5, date: '2026-11-24', kind: 'in', bankbookId: 'b', amount: 5000 }
  ];
  const p = C.findTransfers(tx);
  assert.deepEqual(p.map(x => [x.out.id, x.in.id]), [[1, 2]]);
  tx[0].semok = C.SEMOK_TR_OUT; tx[1].guess = { semok: C.SEMOK_TR_IN, by: 'transfer' };
  assert.ok(C.isTransfer(tx[0]) && C.isTransfer(tx[1]) && !C.isTransfer(tx[2]));
  const v = C.hopeVouchers(tx, '2026-11-01', '2026-11-30');
  assert.deepEqual(v.map(x => x.lines.map(t => t.id)), [[4], [3], [5]]);
});
