/*
 * 돌봄장부 - 계산 핵심 모듈
 * 화면과 상관없는 순수 계산 함수만 모아 둡니다. (Node 테스트에서도 사용)
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------
  // 기본 계정과목 (장기요양기관 재무·회계 규칙 별표 1·2를 바탕으로 정리)
  // 실제 운영 전 최신 규칙 별표와 대조하고, [설정 > 계정과목]에서 고칠 수 있습니다.
  // ---------------------------------------------------------------
  var DEFAULT_ACCOUNTS = [
    // 세입 (수입)
    ['in', '급여수입', '장기요양급여수입', '공단부담금 수입'],
    ['in', '급여수입', '장기요양급여수입', '본인부담금 수입'],
    ['in', '급여수입', '비급여수입', '식재료비'],
    ['in', '급여수입', '비급여수입', '상급침실 이용료'],
    ['in', '급여수입', '비급여수입', '이·미용비'],
    ['in', '급여수입', '비급여수입', '기타 비급여수입'],
    ['in', '보조금수입', '보조금수입', '국고보조금'],
    ['in', '보조금수입', '보조금수입', '시·도 보조금'],
    ['in', '보조금수입', '보조금수입', '시·군·구 보조금'],
    ['in', '보조금수입', '보조금수입', '기타 보조금'],
    ['in', '후원금수입', '후원금수입', '지정후원금'],
    ['in', '후원금수입', '후원금수입', '비지정후원금'],
    ['in', '차입금', '차입금', '금융기관 차입금'],
    ['in', '차입금', '차입금', '기타 차입금'],
    ['in', '전입금', '전입금', '법인 전입금'],
    ['in', '전입금', '전입금', '기타 전입금'],
    ['in', '이월금', '이월금', '전년도 이월금'],
    ['in', '잡수입', '잡수입', '예금이자 수입'],
    ['in', '잡수입', '잡수입', '불용품 매각대'],
    ['in', '잡수입', '잡수입', '기타 잡수입'],
    // 세출 (지출)
    ['out', '사무비', '인건비', '급여'],
    ['out', '사무비', '인건비', '제수당'],
    ['out', '사무비', '인건비', '일용잡급'],
    ['out', '사무비', '인건비', '퇴직금 및 퇴직적립금'],
    ['out', '사무비', '인건비', '사회보험부담비용'],
    ['out', '사무비', '인건비', '기타 후생경비'],
    ['out', '사무비', '업무추진비', '기관운영비'],
    ['out', '사무비', '업무추진비', '직책보조비'],
    ['out', '사무비', '업무추진비', '회의비'],
    ['out', '사무비', '운영비', '여비'],
    ['out', '사무비', '운영비', '수용비 및 수수료'],
    ['out', '사무비', '운영비', '공공요금'],
    ['out', '사무비', '운영비', '제세공과금'],
    ['out', '사무비', '운영비', '차량비'],
    ['out', '사무비', '운영비', '임차료'],
    ['out', '사무비', '운영비', '기타 운영비'],
    ['out', '재산조성비', '시설비', '시설비'],
    ['out', '재산조성비', '시설비', '자산취득비'],
    ['out', '재산조성비', '시설비', '시설장비 유지비'],
    ['out', '사업비', '사업운영비', '급식비'],
    ['out', '사업비', '사업운영비', '연료비'],
    ['out', '사업비', '사업운영비', '프로그램 사업비'],
    ['out', '사업비', '사업운영비', '기타 사업비'],
    ['out', '과년도지출', '과년도지출', '과년도지출'],
    ['out', '상환금', '부채상환금', '원금 상환금'],
    ['out', '상환금', '부채상환금', '이자 지급금'],
    ['out', '반환금', '반환금', '보조금 반환금'],
    ['out', '반환금', '반환금', '공단 환수금'],
    ['out', '잡지출', '잡지출', '잡지출'],
    ['out', '예비비', '예비비', '예비비']
  ];

  function defaultAccounts() {
    var inNo = 0, outNo = 0;
    return DEFAULT_ACCOUNTS.map(function (a) {
      var code = a[0] === 'in' ? 'I' + pad(++inNo, 3) : 'O' + pad(++outNo, 3);
      return { id: code, kind: a[0], gwan: a[1], hang: a[2], mok: a[3], active: true };
    });
  }

  // 2026년 기준 요율 (근로자 부담분, %). [설정]에서 바꿀 수 있습니다.
  var DEFAULT_RATES = {
    pension: 4.75,          // 국민연금 (총 9.5%의 절반)
    pensionMinBase: 400000, // 국민연금 기준소득월액 하한
    pensionMaxBase: 6370000,// 국민연금 기준소득월액 상한
    health: 3.595,          // 건강보험 (총 7.19%의 절반)
    ltcRatio: 13.14,        // 장기요양보험료 = 건강보험료 × 13.14%
    employment: 0.9,        // 고용보험 실업급여 (근로자)
    employerEmploymentExtra: 0.25, // 고용안정·직업능력개발 (사업주만, 150인 미만)
    industrial: 0.7,        // 산재보험 (사업주만, 업종별로 확인 필요)
    localTaxRatio: 10       // 지방소득세 = 소득세 × 10%
  };

  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }

  // 10원 미만 버림
  function floor10(x) { return Math.floor((Number(x) || 0) / 10) * 10; }

  function num(x) { var n = Number(String(x == null ? '' : x).replace(/,/g, '')); return isFinite(n) ? n : 0; }

  /**
   * 직원 1명의 한 달 급여 계산
   * input: { base, taxableAllowance, overtime, nonTaxable, incomeTax, otherDeduction, insured:{pension,health,employment} }
   */
  function calcPay(input, rates) {
    rates = rates || DEFAULT_RATES;
    var base = num(input.base);
    var taxAllow = num(input.taxableAllowance);
    var overtime = num(input.overtime);
    var nonTax = num(input.nonTaxable);
    var insured = input.insured || { pension: true, health: true, employment: true };

    var taxable = base + taxAllow + overtime;         // 보험료·세금 기준 (비과세 제외)
    var gross = taxable + nonTax;                      // 총 지급액

    var pBase = Math.min(Math.max(taxable, rates.pensionMinBase), rates.pensionMaxBase);
    var pension = insured.pension && taxable > 0 ? floor10(pBase * rates.pension / 100) : 0;
    var health = insured.health && taxable > 0 ? floor10(taxable * rates.health / 100) : 0;
    var ltc = insured.health && taxable > 0 ? floor10(health * rates.ltcRatio / 100) : 0;
    var employment = insured.employment && taxable > 0 ? floor10(taxable * rates.employment / 100) : 0;
    var incomeTax = floor10(num(input.incomeTax));
    var localTax = floor10(incomeTax * rates.localTaxRatio / 100);
    var other = num(input.otherDeduction);

    var deductions = pension + health + ltc + employment + incomeTax + localTax + other;

    // 사업주 부담분
    var erEmployment = insured.employment && taxable > 0
      ? floor10(taxable * (rates.employment + rates.employerEmploymentExtra) / 100) : 0;
    var erIndustrial = taxable > 0 ? floor10(taxable * rates.industrial / 100) : 0;
    var employer = pension + health + ltc + erEmployment + erIndustrial;

    return {
      base: base, taxableAllowance: taxAllow, overtime: overtime, nonTaxable: nonTax,
      taxable: taxable, gross: gross,
      pension: pension, health: health, ltc: ltc, employment: employment,
      incomeTax: incomeTax, localTax: localTax, otherDeduction: other,
      deductions: deductions, net: gross - deductions,
      employerShare: employer,
      employerDetail: { pension: pension, health: health, ltc: ltc, employment: erEmployment, industrial: erIndustrial }
    };
  }

  /** 본인부담금 = 급여비용 × 본인부담률(%) , 10원 미만 버림 */
  function calcCopay(totalCost, ratePercent) {
    return floor10(num(totalCost) * num(ratePercent) / 100);
  }

  function sortTx(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.seq || 0) - (b.seq || 0);
    });
  }

  /**
   * 현금출납부: 기간 내 거래를 날짜순으로 정렬하고 잔액을 이어서 계산
   * opening: 기간 시작 전 잔액
   */
  function cashbook(transactions, opening, from, to) {
    var bal = num(opening);
    var sorted = sortTx(transactions);
    var before = 0, rows = [], inSum = 0, outSum = 0;
    sorted.forEach(function (t) {
      var amt = num(t.amount);
      if (from && t.date < from) { bal += t.kind === 'in' ? amt : -amt; return; }
      if (to && t.date > to) return;
      if (t.kind === 'in') { bal += amt; inSum += amt; } else { bal -= amt; outSum += amt; }
      rows.push({ tx: t, income: t.kind === 'in' ? amt : 0, expense: t.kind === 'out' ? amt : 0, balance: bal });
    });
    var startBal = bal - inSum + outSum;
    return { opening: startBal, rows: rows, income: inSum, expense: outSum, closing: bal };
  }

  /** 과목별 합계 { accountId: 합계 } */
  function sumByAccount(transactions, from, to) {
    var out = {};
    transactions.forEach(function (t) {
      if (from && t.date < from) return;
      if (to && t.date > to) return;
      out[t.accountId] = (out[t.accountId] || 0) + num(t.amount);
    });
    return out;
  }

  /** 월별 합계 [{month:'2027-01', income, expense}] (1~12월) */
  function monthly(transactions, year) {
    var res = [];
    for (var m = 1; m <= 12; m++) res.push({ month: year + '-' + pad(m, 2), income: 0, expense: 0 });
    transactions.forEach(function (t) {
      if (!t.date || t.date.slice(0, 4) !== String(year)) return;
      var i = Number(t.date.slice(5, 7)) - 1;
      if (i < 0 || i > 11) return;
      if (t.kind === 'in') res[i].income += num(t.amount); else res[i].expense += num(t.amount);
    });
    return res;
  }

  /**
   * 예산 대비 집행 (세입·세출 명세서 / 결산서용)
   * accounts, budget {accountId: 금액}, actual {accountId: 금액}
   * 관 > 항 > 목 순서의 행 목록을 돌려줍니다.
   */
  function budgetReport(accounts, kind, budget, actual) {
    budget = budget || {}; actual = actual || {};
    var rows = [], totals = { budget: 0, actual: 0 };
    var gwanMap = {}, order = [];
    accounts.filter(function (a) { return a.kind === kind; }).forEach(function (a) {
      if (!gwanMap[a.gwan]) { gwanMap[a.gwan] = {}; order.push(a.gwan); }
      if (!gwanMap[a.gwan][a.hang]) gwanMap[a.gwan][a.hang] = [];
      gwanMap[a.gwan][a.hang].push(a);
    });
    order.forEach(function (g) {
      var gRow = { level: 'gwan', name: g, budget: 0, actual: 0 };
      rows.push(gRow);
      Object.keys(gwanMap[g]).forEach(function (h) {
        var hRow = { level: 'hang', name: h, budget: 0, actual: 0 };
        rows.push(hRow);
        gwanMap[g][h].forEach(function (a) {
          var b = num(budget[a.id]), x = num(actual[a.id]);
          rows.push({ level: 'mok', name: a.mok, accountId: a.id, budget: b, actual: x });
          hRow.budget += b; hRow.actual += x; gRow.budget += b; gRow.actual += x;
          totals.budget += b; totals.actual += x;
        });
      });
    });
    rows.forEach(function (r) {
      r.diff = r.budget - r.actual;
      r.rate = r.budget ? Math.round(r.actual / r.budget * 1000) / 10 : null;
    });
    totals.diff = totals.budget - totals.actual;
    return { rows: rows, totals: totals };
  }

  /** 숫자 → "1,234,567" */
  function won(n) {
    n = Math.round(num(n));
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + s;
  }

  /** CSV 문자열 만들기 (엑셀에서 한글이 깨지지 않게 BOM 포함은 호출하는 쪽에서) */
  function toCSV(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var s = c == null ? '' : String(c);
        if (/^[=+\-@\t\r]/.test(s) && !/^-?[\d,.]+$/.test(s)) s = "'" + s; // 수식 주입 방지
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  var api = {
    DEFAULT_RATES: DEFAULT_RATES,
    defaultAccounts: defaultAccounts,
    calcPay: calcPay,
    calcCopay: calcCopay,
    cashbook: cashbook,
    sumByAccount: sumByAccount,
    monthly: monthly,
    budgetReport: budgetReport,
    floor10: floor10,
    num: num,
    won: won,
    pad: pad,
    toCSV: toCSV,
    sortTx: sortTx
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(this);
