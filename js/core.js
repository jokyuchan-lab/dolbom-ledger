/*
 * 계산 핵심 모듈 (화면과 무관한 순수 함수. Node 테스트에서도 사용)
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------
  // 계정과목 (장기요양기관 재무·회계 규칙 별표 기준, 관/항/목/세목 코드)
  // 세목코드 9자리: [4=세입,5=세출][관2][항2][목2][세목2]
  // ---------------------------------------------------------------
  var GWAN = {
    in: { 1: '입소(이용)자부담금수입', 2: '사업수입', 3: '과년도수입', 4: '보조금수입', 5: '후원금수입', 6: '요양급여수입', 7: '차입금', 8: '전입금', 9: '이월금', 10: '잡수입', 11: '적립금 및 준비금(특별회계)', 12: '자금이체(수입)' },
    out: { 1: '사무비', 2: '재산조성비', 3: '사업비', 4: '전출금', 5: '과년도지출', 6: '상환금', 7: '잡지출', 8: '예비비 및 기타', 9: '적립금 및 준비금', 10: '적립금 및 준비금지출(특별회계)', 11: '자금이체(지출)' }
  };
  var HANG = {
    in: { 11: '입소(이용)비용수입', 21: '사업수입', 31: '과년도수입', 41: '보조금수입', 51: '후원금수입', 61: '요양급여수입', 71: '차입금', 81: '전입금', 91: '이월금', 101: '잡수입', 111: '운영충당 적립금 및 환경개선준비금', 121: '자금이체(수입)' },
    out: { 11: '인건비', 12: '업무추진비', 13: '운영비', 21: '시설비', 31: '운영비', 33: '사업비', 34: '복지용구취득비', 41: '전출금', 51: '과년도지출', 61: '부채상환금', 71: '잡지출', 81: '예비비 및 기타', 91: '운영충당 적립금 및 환경개선준비금', 101: '운영충당 적립금지출 및 환경개선준비금지출', 111: '자금이체(지출)' }
  };
  var MOK = {
    in: { 111: '입소(이용)비용수입', 112: '본인부담금수입', 113: '식재료비수입', 114: '상급침실이용료', 115: '이미용비', 116: '기타비급여수입', 211: '사업수입', 311: '과년도수입', 411: '국고보조금', 412: '시도보조금', 413: '시군구보조금', 414: '기타보조금', 511: '지정후원금', 512: '비지정후원금', 611: '장기요양급여수입', 612: '가산금수입', 711: '금융기관차입금', 712: '기타차입금', 811: '법인전입금', 812: '법인전입금(후원금)', 813: '기타전입금', 814: '기타전입금(후원금)', 911: '전년도이월금', 912: '전년도이월금(후원금)', 913: '전년도이월금(식재료비)', 914: '이월사업비', 915: '전월이월금', 1011: '불용품매각대', 1012: '기타예금이자수입', 1013: '직원식재료수입', 1014: '기타잡수입', 1111: '운영충당적립금', 1112: '시설환경개선준비금', 1211: '자금이체(수입)' },
    out: { 111: '급여', 112: '각종수당', 113: '일용잡급', 115: '퇴직금 및 퇴직적립금', 116: '사회보험부담금', 117: '기타후생경비', 121: '기관운영비', 122: '직책보조비', 123: '회의비', 131: '여비', 132: '수용비 및 수수료', 133: '공공요금 및 각종 제세공과금', 134: '제세공과금', 135: '차량비', 136: '임차료', 137: '기타운영비', 211: '시설비', 212: '자산취득비', 213: '시설장비유지비', 311: '생계비', 312: '수용기관경비', 313: '피복비', 314: '의료비', 315: '장의비', 316: '직업재활비', 317: '자활사업비', 318: '특별급식비', 319: '연료비', 331: '프로그램 사업비', 341: '대여용구취득비', 342: '판매용구취득비', 411: '법인회계전출금', 412: '기타전출금', 511: '과년도지출', 611: '원금상환금', 612: '이자지불금', 711: '잡지출', 811: '예비비', 812: '반환금', 911: '운영충당적립금', 912: '시설환경 개선준비금', 1011: '운영충당적립금 지출', 1012: '시설환경개선 준비금 지출', 1111: '자금이체(지출)' }
  };
  var SEMOK_LIST = [
    '401010101:입소(이용)비용수입', '401010201:본인부담금수입', '401010301:식재료비수입', '401010401:상급침실이용료', '401010501:이미용비', '401010601:기타비급여수입',
    '402010101:사업수입', '403010101:과년도수입', '404010101:국고보조금', '404010201:시도보조금', '404010301:시군구보조금', '404010401:기타보조금',
    '405010101:지정후원금', '405010201:비지정후원금',
    '406010101:장기요양급여수입(인건비비율 반영)', '406010102:장기요양급여수입(인건비비율 미반영)', '406010201:가산금수입(인건비비율 반영)', '406010202:가산금수입(인건비비율 미반영)',
    '407010101:금융기관차입금', '407010201:기타차입금', '408010101:법인전입금', '408010201:법인전입금(후원금)', '408010301:기타전입금', '408010401:기타전입금(후원금)',
    '409010101:전년도이월금', '409010201:전년도이월금(후원금)', '409010301:전년도이월금(식재료비)', '409010401:이월사업비', '409010501:전월이월금',
    '410010101:불용품매각대', '410010201:기타예금이자수입', '410010301:직원식재료수입', '410010401:기타잡수입', '411010101:운영충당적립금', '411010201:시설환경개선준비금', '412000001:자금이체(수입)',
    '501010101:급여(직접비)', '501010102:급여(간접비)', '501010201:각종수당(직접비)', '501010202:각종수당(간접비)', '501010301:일용잡급(직접비)', '501010302:일용잡급(간접비)',
    '501010501:퇴직금 및 퇴직적립금(직접비)', '501010502:퇴직금 및 퇴직적립금(간접비)', '501010601:사회보험부담금(직접비)', '501010602:사회보험부담금(간접비)', '501010701:기타후생경비',
    '501020101:기관운영비', '501020201:직책보조비', '501020301:회의비', '501030101:여비', '501030201:수용비 및 수수료', '501030301:공공요금 및 각종 제세공과금', '501030401:제세공과금', '501030501:차량비', '501030601:임차료', '501030701:기타운영비',
    '502010101:시설비', '502010201:자산취득비', '502010301:시설장비유지비',
    '503010101:생계비', '503010201:수용기관경비', '503010301:피복비', '503010401:의료비', '503010501:장의비', '503010601:직업재활비', '503010701:자활사업비', '503010801:특별급식비', '503010901:연료비',
    '503030101:프로그램 사업비', '503040101:대여용구취득비', '503040201:판매용구취득비', '504010101:법인회계전출금', '504010201:기타전출금', '505010101:과년도지출', '506010101:원금상환금', '506010201:이자지불금',
    '507010101:잡지출', '508010101:예비비', '508010201:반환금', '509010101:운영충당적립금', '509010201:시설환경 개선준비금', '510010101:운영충당적립금 지출', '510010201:시설환경개선 준비금 지출', '511000001:자금이체(지출)'
  ];

  function semokInfo(code) {
    code = String(code || '');
    if (code.length !== 9) return null;
    var kind = code[0] === '4' ? 'in' : 'out';
    var g = Number(code.slice(1, 3)), h = Number(code.slice(3, 5)), m = Number(code.slice(5, 7));
    var hangCode = String(g) + String(h), mokCode = String(g) + String(h) + String(m);
    if (code === '412000001' || code === '511000001') { hangCode = String(g) + '1'; mokCode = String(g) + '11'; }
    var nm = '';
    for (var i = 0; i < SEMOK_LIST.length; i++) if (SEMOK_LIST[i].slice(0, 9) === code) { nm = SEMOK_LIST[i].slice(10); break; }
    return {
      code: code, kind: kind, name: nm,
      gwan: g, gwanName: GWAN[kind][g] || '',
      hang: hangCode, hangName: HANG[kind][hangCode] || '',
      mok: mokCode, mokName: MOK[kind][mokCode] || ''
    };
  }
  function semoks(kind) {
    return SEMOK_LIST.filter(function (s) { return !kind || (kind === 'in' ? s[0] === '4' : s[0] === '5'); })
      .map(function (s) { return semokInfo(s.slice(0, 9)); });
  }

  var SERVICES = ['방문요양', '방문목욕', '방문간호', '주야간보호', '공동생활', '요양원', '복지용구', '단기보호'];
  var FUNDS = ['보조금', '자부담', '후원금', '수익사업'];
  var POSITIONS = ['시설장(관리책임자)', '사무국장', '사회복지사', '요양보호사 1급', '요양보호사 2급', '간호사', '간호조무사', '물리치료사', '작업치료사', '치과위생사', '사무원', '영양사', '조리원', '위생원', '관리인', '보조원 운전사', '의사', '치과의사', '한의사', '대표자', '기타'];
  var COPAY_TYPES = [['기초(0%)', 0], ['감경(6%)', 6], ['감경(7.5%)', 7.5], ['감경(9%)', 9], ['의료(6%)', 6], ['의료(7.5%)', 7.5], ['의료(9%)', 9], ['의료급여(10%)', 10], ['일반(15%)', 15], ['일반(20%)', 20]];
  var GRADES = ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급'];
  var BANKS = ['산업', '기업', '국민', '외환', '수협', '농협', '우리', 'SC', '한국씨티', '대구', '부산', '광주', '제주', '전북', '경남', '새마을금고', '신협', '상호저축', 'HSBC', '도이치', '산림조합중앙회', '우체국', '하나', '신한', '카카오뱅크', '토스뱅크', '케이뱅크'];

  // 4대보험 등 요율 (근로자 부담분 %, 2026년 기준) - [업체 정보]에서 변경
  var DEFAULT_RATES = {
    pension: 4.75, pensionMinBase: 400000, pensionMaxBase: 6370000,
    health: 3.595, ltcRatio: 13.14, employment: 0.9, employerEmploymentExtra: 0.25,
    industrial: 0.75, localTaxRatio: 10
  };

  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function floor10(x) { return Math.floor((Number(x) || 0) / 10) * 10; }
  function num(x) { var n = Number(String(x == null ? '' : x).replace(/[,\s원]/g, '')); return isFinite(n) ? n : 0; }
  function won(n) {
    n = Math.round(num(n));
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + s;
  }

  // ---------------------------------------------------------------
  // 급여 계산 (시급제 / 월급제 공통)
  // emp.pay: 설정, work: 그 달 근무(시간), manual: 그 달 직접 입력 금액
  // ---------------------------------------------------------------
  function calcSalary(pay, work, manual, rates, opts) {
    pay = pay || {}; work = work || {}; manual = manual || {}; rates = rates || DEFAULT_RATES; opts = opts || {};
    var r = {};
    var base = num(pay.baseWage);                 // 기준 시급(시급제) 또는 기준 급여(월급제)
    var hourly = pay.type === '월급' ? num(pay.ordinaryHourly) || Math.round(base / 209) : base;
    var pct = function (k, d) { var v = pay[k]; return v === undefined || v === '' ? d : num(v); };

    if (pay.type === '월급') {
      if (num(manual.midDays) > 0 && num(manual.midDaily) > 0) r.basic = Math.round(num(manual.midDays) * num(manual.midDaily));
      else r.basic = base;
      r.weekly = 0; r.annual = 0;
    } else {
      // 시급제: 서비스별 시급 × 시간, 그 외 근무는 기준 시급 × 시간
      var svc = 0;
      [['care', 'careWage'], ['familyCare', 'familyCareWage'], ['bath', 'bathWage'], ['familyBath', 'familyBathWage'], ['nurse', 'nurseWage'], ['familyNurse', 'familyNurseWage']].forEach(function (p) {
        var h = num(work[p[0]]); if (!h) return;
        svc += Math.round(h * (num(pay[p[1]]) || base));
      });
      var otherHours = Math.max(0, num(work.total) - ['care', 'familyCare', 'bath', 'familyBath', 'nurse', 'familyNurse'].reduce(function (s, k) { return s + num(work[k]); }, 0));
      r.basic = svc + Math.round(otherHours * base);
      r.weekly = pay.allowanceMode === '포괄' ? 0 : Math.round(num(work.total) * num(pay.weeklyPerHour));
      r.annual = pay.allowanceMode === '포괄' ? 0 : Math.round(num(work.total) * num(pay.annualPerHour));
    }
    r.overtime = Math.round(num(work.overtime) * hourly * pct('otPct', 50) / 100);
    r.night = Math.round((num(work.night) + num(work.deepNight)) * hourly * pct('nightPct', 50) / 100);
    r.holiday = Math.round((num(work.holiday) + num(work.publicHoliday)) * hourly * pct('holidayPct', 50) / 100);
    r.extraAdd = Math.round(num(work.extra) * hourly * pct('extraPct', 0) / 100);

    // 직접 입력 과세 수당
    ['severe', 'nurseAdd', 'tenure', 'senior', 'position', 'special', 'etc1', 'etc2', 'misc'].forEach(function (k) { r[k] = num(manual[k] !== undefined ? manual[k] : pay[k]); });

    // 비과세 (시간당 설정이면 시간 × 단가)
    var nonTaxHourly = pay.nonTaxHourly;
    var nt = function (k) { var v = num(manual[k] !== undefined ? manual[k] : pay[k]); return nonTaxHourly && pay.type !== '월급' ? Math.round(v * num(work.total)) : v; };
    r.meal = nt('meal'); r.car = nt('car'); r.child = nt('child'); r.nightNonTax = 0; r.etcNonTax = num(manual.etcNonTax !== undefined ? manual.etcNonTax : pay.etcNonTax);
    // 전환수당: 연장·야간·휴일 수당을 비과세(생산직 야간근로수당 비과세)로 옮김
    if (pay.convertNight) { r.nightNonTax += r.night; r.night = 0; }
    if (pay.convertOvertime) { r.nightNonTax += r.overtime; r.overtime = 0; }
    if (pay.convertHoliday) { r.nightNonTax += r.holiday; r.holiday = 0; }

    r.taxable = r.basic + r.weekly + r.annual + r.overtime + r.night + r.holiday + r.extraAdd +
      r.severe + r.nurseAdd + r.tenure + r.senior + r.position + r.special + r.etc1 + r.etc2 + r.misc;
    r.nonTaxable = r.meal + r.car + r.child + r.nightNonTax + r.etcNonTax;
    r.gross = r.taxable + r.nonTaxable;

    // 공제
    var ins = pay.ins || {};
    var pensionBase = num(pay.pensionBase) || r.taxable;
    pensionBase = Math.min(Math.max(pensionBase, rates.pensionMinBase), rates.pensionMaxBase);
    var age = num(opts.age);
    r.pension = ins.pension && r.taxable > 0 && !(age >= 60) ? floor10(pensionBase * rates.pension / 100 * (1 - num(ins.pensionDurunuri) / 100)) : 0;
    r.health = ins.health && r.taxable > 0 ? floor10(r.taxable * rates.health / 100 * (1 - num(ins.healthReduce) / 100)) : 0;
    r.ltc = r.health ? floor10(r.health * rates.ltcRatio / 100) : 0;
    var empOk = ins.employment && r.taxable > 0 && !ins.over65;
    r.employment = empOk ? floor10(r.taxable * rates.employment / 100 * (1 - num(ins.employmentDurunuri) / 100)) : 0;
    r.incomeTax = floor10(num(manual.incomeTax !== undefined ? manual.incomeTax : pay.incomeTax));
    r.localTax = floor10(r.incomeTax * rates.localTaxRatio / 100);
    r.copayDeduct = pay.copayDeduct ? num(manual.copayDeduct) : 0;
    r.mealDeduct = num(manual.mealDeduct);
    r.dedTenure = num(manual.dedTenure);
    r.dedSenior = num(manual.dedSenior);
    r.dedEtc = num(manual.dedEtc);
    r.deductions = r.pension + r.health + r.ltc + r.employment + r.incomeTax + r.localTax + r.copayDeduct + r.mealDeduct + r.dedTenure + r.dedSenior + r.dedEtc;
    r.net = r.gross - r.deductions;

    // 사업주 부담분, 퇴직적립금
    r.erPension = r.pension; r.erHealth = r.health; r.erLtc = r.ltc;
    r.erEmployment = empOk || (ins.employment && ins.over65) ? floor10(r.taxable * ((ins.over65 ? 0 : rates.employment) + rates.employerEmploymentExtra) / 100) : 0;
    r.erIndustrial = ins.industrial !== false && r.taxable > 0 ? floor10(r.taxable * rates.industrial / 100) : 0;
    r.employerShare = r.erPension + r.erHealth + r.erLtc + r.erEmployment + r.erIndustrial;
    r.retireReserve = pay.severance === false ? 0 : Math.round(r.gross / 12);
    return r;
  }

  /** 퇴직금 = 1일 평균임금 × 30 × 재직일수 / 365 (평균임금: 직전 3개월 임금 / 그 기간 일수) */
  function calcSeverance(startDate, endDate, last3Wages, last3Days, excludeMonths) {
    var s = new Date(startDate), e = new Date(endDate);
    if (isNaN(s) || isNaN(e) || e <= s) return { days: 0, avgDaily: 0, amount: 0 };
    var days = Math.round((e - s) / 86400000) + 1 - Math.round(num(excludeMonths) * 30.4);
    var wages = (last3Wages || []).reduce(function (a, b) { return a + num(b); }, 0);
    var d3 = num(last3Days) || 92;
    var avg = wages / d3;
    return { days: days, avgDaily: Math.round(avg), amount: days >= 365 ? Math.floor(avg * 30 * days / 365) : 0 };
  }

  function calcCopay(totalCost, ratePercent) { return floor10(num(totalCost) * num(ratePercent) / 100); }

  function sortTx(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.seq || 0) - (b.seq || 0);
    });
  }

  /** 현금출납부 */
  /**
   * 이월금(관 9: 전년도이월금 등)은 통장 돈이 새로 들어온 것이 아니라 작년 잔액을 장부에 옮겨 적은 것.
   * 결산서(세입)에는 들어가지만 통장 잔액·현금출납부 계산에서는 뺀다. (실버원도 같은 방식)
   */
  function isCarry(t) { return !!t && t.kind === 'in' && /^409/.test(String(t.semok || '')); }
  function cashDelta(t) { return isCarry(t) ? 0 : (t.kind === 'in' ? 1 : -1) * num(t.amount); }
  function cashbook(transactions, opening, from, to) {
    var bal = num(opening), sorted = sortTx(transactions.filter(function (t) { return !isCarry(t); })), rows = [], inSum = 0, outSum = 0;
    sorted.forEach(function (t) {
      var amt = num(t.amount);
      if (from && t.date < from) { bal += t.kind === 'in' ? amt : -amt; return; }
      if (to && t.date > to) return;
      if (t.kind === 'in') { bal += amt; inSum += amt; } else { bal -= amt; outSum += amt; }
      rows.push({ tx: t, income: t.kind === 'in' ? amt : 0, expense: t.kind === 'out' ? amt : 0, balance: bal });
    });
    return { opening: bal - inSum + outSum, rows: rows, income: inSum, expense: outSum, closing: bal };
  }

  /** 세목별 합계 { 세목코드: 합계 } */
  function sumBySemok(transactions, from, to) {
    var out = {};
    transactions.forEach(function (t) {
      if (from && t.date < from) return;
      if (to && t.date > to) return;
      var k = t.semok || (t.kind === 'in' ? '0in' : '0out');
      out[k] = (out[k] || 0) + num(t.amount);
    });
    return out;
  }

  /** 월별 × 세목 합계 (연별시산표) */
  function monthlyBySemok(transactions, year) {
    var out = {};
    transactions.forEach(function (t) {
      if (!t.date || t.date.slice(0, 4) !== String(year)) return;
      var k = t.semok || (t.kind === 'in' ? '0in' : '0out');
      if (!out[k]) out[k] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      out[k][Number(t.date.slice(5, 7)) - 1] += num(t.amount);
    });
    return out;
  }

  /**
   * 세입·세출 결산서: 관 > 항 > 목 순 행 목록
   * budget: { 목코드: 금액 }, actual: { 세목코드: 금액 }
   */
  function settlement(kind, budgetByMok, actualBySemok) {
    budgetByMok = budgetByMok || {}; actualBySemok = actualBySemok || {};
    var mokActual = {};
    Object.keys(actualBySemok).forEach(function (c) {
      var i = semokInfo(c); if (!i || i.kind !== kind) return;
      mokActual[i.mok] = (mokActual[i.mok] || 0) + num(actualBySemok[c]);
    });
    var rows = [], seen = {}, totals = { budget: 0, actual: 0 }, gRow = null, hRow = null;
    semoks(kind).forEach(function (s) {
      if (seen[s.mok]) return; seen[s.mok] = 1;
      if (!gRow || gRow.code !== s.gwan) { gRow = { level: 'gwan', code: s.gwan, name: s.gwanName, budget: 0, actual: 0 }; rows.push(gRow); hRow = null; }
      if (!hRow || hRow.code !== s.hang) { hRow = { level: 'hang', code: s.hang, name: s.hangName, budget: 0, actual: 0 }; rows.push(hRow); }
      var b = num(budgetByMok[s.mok]), a = num(mokActual[s.mok]);
      rows.push({ level: 'mok', code: s.mok, name: s.mokName, budget: b, actual: a });
      gRow.budget += b; gRow.actual += a; hRow.budget += b; hRow.actual += a; totals.budget += b; totals.actual += a;
    });
    rows.forEach(function (r) { r.diff = r.budget - r.actual; r.rate = r.budget ? Math.round(r.actual / r.budget * 1000) / 10 : null; });
    totals.diff = totals.budget - totals.actual;
    return { rows: rows, totals: totals };
  }


  /**
   * 세목 글자 → 세목코드. "501010101", "[501010101] 급여(직접비)", "급여(직접비)",
   * "사무비 > 인건비 > 급여 > 급여(직접비)" 같은 모양을 모두 받는다.
   */
  function semokFromText(text, kind) {
    var t = String(text == null ? '' : text).trim();
    if (!t) return '';
    var m = t.match(/[45]\d{8}/);
    if (m && semokInfo(m[0]) && semokInfo(m[0]).name) return m[0];
    var norm = function (x) { return String(x).replace(/\s|\[.*?\]|^\d+[.)]?/g, ''); };
    var last = norm(t.split(/>|\/|::|→/).pop());
    var list = semoks(kind);
    var hit = list.filter(function (s) { return norm(s.name) === last; });
    if (hit.length) return hit[0].code;
    hit = list.filter(function (s) { return norm(t).indexOf(norm(s.name)) >= 0; })
      .sort(function (a, b) { return b.name.length - a.name.length; });
    return hit.length ? hit[0].code : '';
  }
  /** 본인부담 글자/숫자 → 본인부담금 구분 */
  function copayTypeFromText(text) {
    var t = String(text == null ? '' : text).replace(/\s/g, '');
    if (!t) return '';
    var exact = COPAY_TYPES.find(function (c) { return c[0] === t; });
    if (exact) return exact[0];
    var n = t.match(/(\d+(?:\.\d+)?)/); var rate = n ? Number(n[1]) : null;
    var word = /기초/.test(t) ? '기초' : /의료급여/.test(t) ? '의료급여' : /의료/.test(t) ? '의료' : /감경/.test(t) ? '감경' : /일반/.test(t) ? '일반' : '';
    var c = COPAY_TYPES.find(function (x) { return (!word || x[0].indexOf(word) === 0) && (rate == null || x[1] === rate); });
    return c ? c[0] : '';
  }

  /** 유사세목 자동 분류: 적요/입출금자에 키워드가 들어 있으면 그 세목 */
  function classify(text, kind, rules) {
    text = String(text || '');
    for (var i = 0; i < (rules || []).length; i++) {
      var r = rules[i];
      if (r.kind !== kind) continue;
      var kws = (r.keywords || []).filter(Boolean);
      for (var j = 0; j < kws.length; j++) if (text.indexOf(kws[j]) >= 0) return r.semok;
    }
    return '';
  }


  /* ---------- 세목 추천 (지난 장부에서 배우기) ----------
   * 세목이 정해진 거래들로 "적요 낱말·금액·통장 → 세목"을 배워서,
   * 세목이 없는 거래에 가장 그럴듯한 세목과 확신도(0~1)를 준다.
   * 원래 세목은 건드리지 않는다. */
  function descTokens(desc) {
    var d = String(desc || '').replace(/\s+/g, ' ').trim();
    var out = [];
    if (!d) return ['d:'];
    var norm = d.replace(/[0-9]+/g, '#').replace(/[()\[\]{}.,_\-\/:;'"~]+/g, ' ').replace(/\s+/g, ' ').trim();
    out.push('d:' + norm);
    norm.split(' ').forEach(function (w) { if (w && w !== '#') out.push('w:' + w); });
    var c = norm.replace(/[\s#]/g, '');
    for (var i = 0; i + 1 < c.length; i++) out.push('b:' + c.slice(i, i + 2));
    return out;
  }
  function guessFeatures(t) {
    var f = descTokens(t.desc);
    // 금액 크기(10배마다 2칸). 같은 적요라도 금액대가 다르면 세목이 갈리는 경우(직접/간접 급여, 소득세 등)를 구분
    var lb = Math.round(Math.log(Math.abs(num(t.amount)) + 1) / Math.LN10 * 2);
    f.push('m:' + lb);
    f.push('x:' + f[0].slice(2) + '|' + lb);
    f.push('k:' + (t.bankbookId || '') + '|' + (t.srv || ''));
    if (t.recipientId) f.push('r:1');
    var seen = {};
    return f.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; });
  }
  // 같은 적요(d) > 적요+금액대(x) > 낱말(w) > 글자쌍(b). 2025-07~2026-10을 한 달씩 맞혀 보며 고른 무게.
  var FEATURE_WEIGHT = { d: 3, x: 2, w: 1.5, b: 0.4, m: 1, k: 1, r: 2 };
  // label: 배울 정답 (기본은 세목). 희망이음 세목·상대계정을 배울 때 다른 정답을 넘긴다.
  function trainGuesser(txs, label) {
    var m = { in: { n: 0, cls: {}, g: {} }, out: { n: 0, cls: {}, g: {} } };
    (txs || []).forEach(function (t) {
      if (!t || !t.semok || t.semok.charAt(0) === '0' || isCarry(t)) return;
      var y = label ? label(t) : t.semok; if (!y) return;
      var M = m[t.kind === 'in' ? 'in' : 'out'];
      var c = M.cls[y] || (M.cls[y] = { n: 0, f: {} });
      c.n++; M.n++;
      guessFeatures(t).forEach(function (x) { c.f[x] = (c.f[x] || 0) + 1; M.g[x] = (M.g[x] || 0) + 1; });
    });
    return m;
  }
  /**
   * → { semok, conf, second } 또는 null
   * conf ≥ 0.99 이면 "높음": 실버원 장부로 한 달씩 맞혀 보니 이 구간은 약 97%가 맞았다.
   */
  function guessSemok(model, t) {
    var M = model && model[t.kind === 'in' ? 'in' : 'out'];
    if (!M || !M.n) return null;
    var feats = guessFeatures(t).filter(function (x) { return M.g[x]; }), scores = [];
    Object.keys(M.cls).forEach(function (code) {
      var c = M.cls[code], sc = Math.log(c.n / M.n);
      feats.forEach(function (x) {
        var pf = M.g[x] / M.n, p = ((c.f[x] || 0) + pf) / (c.n + 1);
        sc += (FEATURE_WEIGHT[x.charAt(0)] || 1) * Math.log(p / pf);
      });
      scores.push({ code: code, sc: sc });
    });
    scores.sort(function (a, b) { return b.sc - a.sc; });
    var mx = scores[0].sc, tot = 0;
    scores.forEach(function (s) { s.p = Math.exp(s.sc - mx); tot += s.p; });
    var conf = scores[0].p / tot;
    return { semok: scores[0].code, conf: Math.floor(conf * 1000) / 1000, sure: conf >= 0.99, second: scores[1] ? scores[1].code : '' };
  }


  /**
   * 한 달씩 시험: 각 달 이전 장부로만 배워서 그 달 세목을 맞혀 본다 (실제로 쓰는 방식과 같음).
   * → { n, ok, sure, sureOk, months: [{ month, n, ok }], pairs: {"추천>정답": 건수} }
   */
  function backtestGuesser(txs, fromMonth) {
    var lab = (txs || []).filter(function (t) { return t && t.semok && t.semok.charAt(0) !== '0' && !isCarry(t); });
    var months = lab.map(function (t) { return t.date.slice(0, 7); }).filter(function (m, i, a) { return m >= (fromMonth || '') && a.indexOf(m) === i; }).sort();
    var r = { n: 0, ok: 0, sure: 0, sureOk: 0, months: [], pairs: {} };
    months.forEach(function (mo) {
      var model = trainGuesser(lab.filter(function (t) { return t.date < mo; })), row = { month: mo, n: 0, ok: 0 };
      if (!model.in.n && !model.out.n) return;
      lab.forEach(function (t) {
        if (t.date.slice(0, 7) !== mo) return;
        var g = guessSemok(model, t); if (!g) return;
        var hit = g.semok === t.semok;
        row.n++; r.n++; if (hit) { row.ok++; r.ok++; }
        if (g.sure) { r.sure++; if (hit) r.sureOk++; }
        if (!hit) { var k = g.semok + '>' + t.semok; r.pairs[k] = (r.pairs[k] || 0) + 1; }
      });
      r.months.push(row);
    });
    return r;
  }


  /* ---------- 통장 사이 이체 ----------
   * 한 통장에서 나가고 같은 날 다른 통장으로 같은 금액이 들어오면 우리 돈을 옮긴 것(자금이체)이라 수입도 지출도 아니다.
   * 케어포 재무회계는 이런 거래를 [이체내역]으로 따로 빼고, 희망이음 결의서에도 넣지 않는다(2026 희망이음 지출 1,608줄에 자금이체 0줄). */
  var SEMOK_TR_IN = '412000001', SEMOK_TR_OUT = '511000001';
  function isTransferSemok(code) { return code === SEMOK_TR_IN || code === SEMOK_TR_OUT; }
  function openSemok(t) { return !t.semok || t.semok.charAt(0) === '0'; }
  /** → [{ out, in }] 같은 날·같은 금액·다른 통장, 세목이 비었거나 자금이체인 거래끼리 하나씩 짝짓는다 */
  function findTransfers(txs) {
    var ins = {}, used = {}, pairs = [];
    (txs || []).forEach(function (t, i) {
      if (t && t.kind === 'in' && num(t.amount) && (openSemok(t) || t.semok === SEMOK_TR_IN)) (ins[t.date + '|' + num(t.amount)] = ins[t.date + '|' + num(t.amount)] || []).push(i);
    });
    (txs || []).forEach(function (o) {
      if (!o || o.kind !== 'out' || !num(o.amount) || !(openSemok(o) || o.semok === SEMOK_TR_OUT)) return;
      var c = (ins[o.date + '|' + num(o.amount)] || []).filter(function (i) { return !used[i] && txs[i].bankbookId !== o.bankbookId; });
      if (!c.length) return;
      used[c[0]] = 1; pairs.push({ out: o, in: txs[c[0]] });
    });
    return pairs;
  }
  // 이체로 본 거래(세목 자금이체 또는 이체 추천)
  function isTransfer(t) { return isTransferSemok(t.semok) || (openSemok(t) && t.guess && t.guess.by === 'transfer'); }

  /* ---------- 희망이음 결의서 입력표 ----------
   * 희망이음(사회서비스정보시스템)에는 하루 거래를 [날짜 × 통장(사업) × 수입/지출]마다 결의서 한 장으로 묶어 넣는다.
   * 2026년 희망이음 결의서와 앱 장부를 맞춰 보니 이 묶음이 그대로 같았다(예: 10/30 지출 11줄 6,253,500원).
   * 지출 줄에는 희망이음 세목(생계비(이용자)처럼 앱보다 잘게 나뉨)과 상대계정(어느 수입으로 쓴 돈인지)이 더 붙는다. */
  var HOPE_CONTRA_BASE = '장기요양급여수입(인건비비율 반영)';
  // 희망이음 2026 지출 1,608줄에서 세목마다 가장 많이 쓰인 상대계정
  var HOPE_CONTRA = { '503010101': '식재료비수입', '503010201': '본인부담금수입', '503030101': '본인부담금수입', '503010401': '기타비급여수입', '501020301': '본인부담금수입' };
  // 희망이음 세목 이름이 앱(실버원)과 다른 것
  var HOPE_NAME = { '503010101': '생계비(이용자)', '501030301': '공공요금 및 각종 세금공과금' };
  function hopeKey(t) { return t.date + '|' + (t.bankbookId || '') + '|' + (t.kind === 'in' ? 'in' : 'out'); }
  function hopeVouchers(txs, from, to) {
    var map = {}, list = [];
    sortTx((txs || []).filter(function (t) {
      return t && t.date >= (from || '') && t.date <= (to || '9999') && num(t.amount) && !isCarry(t) && !isTransfer(t);
    })).forEach(function (t) {
      var k = hopeKey(t), v = map[k];
      if (!v) { v = map[k] = { key: k, date: t.date, bankbookId: t.bankbookId || '', kind: t.kind === 'in' ? 'in' : 'out', lines: [], total: 0 }; list.push(v); }
      v.lines.push(t); v.total += num(t.amount);
    });
    // 날짜 → 통장 → 지출 먼저 (희망이음 결의번호 순서와 같게)
    return list.sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : a.bankbookId < b.bankbookId ? -1 : a.bankbookId > b.bankbookId ? 1 : (a.kind === 'out' ? -1 : 1);
    });
  }
  function hopeLabel(t) { return t.kind === 'out' && t.hope && t.hope.semok ? t.hope.semok + '|' + (t.hope.contra || '') : ''; }
  // 앱 세목마다 따로 배운다 (앱 세목은 이미 정해진 것이라 그 안에서만 고른다)
  // 상대계정은 쓰는 방식이 바뀐다(2026-08부터 수용비·기관운영비 등을 장기요양급여 → 본인부담금으로).
  // 그래서 세목마다 가장 최근 석 달 치로 배운다. 석 달 안에 없으면 전부로.
  function trainHope(txs) {
    var by = {}, model = {}, last = '';
    (txs || []).forEach(function (t) { if (hopeLabel(t)) { (by[t.semok] = by[t.semok] || []).push(t); if (t.date > last) last = t.date; } });
    var from = last ? dayNum(last) - 92 : 0;
    Object.keys(by).forEach(function (code) {
      var recent = by[code].filter(function (t) { return dayNum(t.date) >= from; });
      model[code] = trainGuesser(recent.length ? recent : by[code], hopeLabel);
    });
    return model;
  }
  /** 한 줄의 희망이음 값 → { semok(희망이음 세목 이름), contra(상대계정), by: 'ssis'|'learn'|'base', sure } */
  function guessHope(model, t) {
    var info = semokInfo(t.semok), name = info ? info.name : '';
    if (!info) return { semok: '', contra: '', by: 'none', sure: false };
    if (t.kind === 'in') return { semok: name, contra: '', by: 'base', sure: true };
    if (t.hope && t.hope.semok) return { semok: t.hope.semok, contra: t.hope.contra || '', by: 'ssis', sure: true };
    var g = model && model[t.semok] ? guessSemok(model[t.semok], t) : null;
    if (g) { var p = g.semok.split('|'); return { semok: p[0], contra: p[1], by: 'learn', sure: g.conf >= 0.99 }; }
    return { semok: HOPE_NAME[t.semok] || name, contra: HOPE_CONTRA[t.semok] || HOPE_CONTRA_BASE, by: 'base', sure: false };
  }
  function hopeStem(s) { return String(s || '').replace(/\(.*$/, '').replace(/\s+/g, ''); }
  /**
   * 희망이음 [세출계정대 세입내역] 줄 { date, semok, contra, amount, desc } 을 앱 지출과 맞춘다(같은 날, 같은 금액).
   * 맞은 거래에 t.hope = { semok, contra, src:'ssis' } 를 붙인다. → { n, matched }
   */
  function matchHope(txs, rows) {
    var byKey = {}, used = {}, matched = 0;
    (txs || []).forEach(function (t, i) {
      if (t && t.kind === 'out') { var k = t.date + '|' + num(t.amount); (byKey[k] = byKey[k] || []).push(i); }
    });
    (rows || []).forEach(function (r) {
      var c = (byKey[r.date + '|' + num(r.amount)] || []).filter(function (i) { return !used[i]; });
      if (!c.length) return;
      var stem = hopeStem(r.semok), desc = String(r.desc || '').replace(/\s+/g, '');
      c.sort(function (a, b) {
        var sa = sc(txs[a]), sb = sc(txs[b]); return sb - sa;
      });
      function sc(t) {
        var i = semokInfo(t.semok) || {}, s = 0;
        if (stem && (hopeStem(i.name) === stem || hopeStem(i.mokName) === stem)) s += 2;
        if (desc && String(t.desc || '').replace(/\s+/g, '') === desc) s += 1;
        return s;
      }
      var t = txs[c[0]]; used[c[0]] = 1; matched++;
      t.hope = { semok: String(r.semok || ''), contra: String(r.contra || ''), src: 'ssis' };
    });
    return { n: (rows || []).length, matched: matched };
  }

  /** 한 달씩 시험: 그 달 이전에 희망이음과 맞춘 지출로만 배워서 그 달 희망이음 세목·상대계정을 맞혀 본다 → { n, semok, contra, both, sure, sureOk } */
  function backtestHope(txs, fromMonth) {
    var lab = (txs || []).filter(function (t) { return hopeLabel(t) && t.semok && t.semok.charAt(0) !== '0'; });
    var months = lab.map(function (t) { return t.date.slice(0, 7); }).filter(function (m, i, a) { return m >= (fromMonth || '') && a.indexOf(m) === i; }).sort();
    var r = { n: 0, semok: 0, contra: 0, both: 0, sure: 0, sureOk: 0 };
    months.forEach(function (mo) {
      var model = trainHope(lab.filter(function (t) { return t.date < mo; }));
      lab.forEach(function (t) {
        if (t.date.slice(0, 7) !== mo) return;
        var g = guessHope(model, { kind: 'out', semok: t.semok, desc: t.desc, amount: t.amount, bankbookId: t.bankbookId, srv: t.srv, recipientId: t.recipientId });
        var a = g.semok === t.hope.semok, b = g.contra === t.hope.contra;
        r.n++; if (a) r.semok++; if (b) r.contra++; if (a && b) r.both++;
        if (g.sure) { r.sure++; if (a && b) r.sureOk++; }
      });
    });
    return r;
  }

  /* ---------- 케어포 수납대장으로 입금 나누기 ----------
   * 수납대장 한 줄 = { date, name, total, copay(급여 본인부담금), meal(비급여 식사·간식) }
   * 통장 입금(금액 = total, 적요에 이름)을 찾아 본인부담금 + 식재료비로 나눈다. */
  var SEMOK_COPAY = '401010201', SEMOK_MEAL = '401010301';
  function dayNum(d) { return Math.round(Date.parse(String(d).slice(0, 10).replace(/\./g, '-')) / 864e5); }
  function findPay(tx, pays, used) {
    if (!tx || tx.kind !== 'in') return null;
    var amt = num(tx.amount), d = dayNum(tx.date), desc = String(tx.desc || ''), best = null, bestScore = -1;
    (pays || []).forEach(function (p, i) {
      if ((used && used[i]) || num(p.total) !== amt || !amt) return;
      var gap = Math.abs(dayNum(p.date) - d); if (gap > 45) return;
      var named = p.name && p.name.length >= 2 && desc.indexOf(p.name) >= 0;
      var score = (named ? 100 : 0) - gap;
      if (score > bestScore) { bestScore = score; best = { i: i, pay: p, named: named }; }
    });
    return best;
  }
  function paySplit(p) {
    var out = [];
    if (num(p.copay)) out.push({ semok: SEMOK_COPAY, amount: num(p.copay) });
    if (num(p.meal)) out.push({ semok: SEMOK_MEAL, amount: num(p.meal) });
    return out;
  }
  /**
   * 지난 장부로 시험: 실버원이 "이름 본인부담금" + "이름 식재료비"로 나눈 입금을 다시 합쳐서,
   * 수납대장으로 나눴을 때 같은 금액이 나오는지 본다. → { n, found, same }
   */
  function backtestPaySplit(txs, pays) {
    var groups = {};
    (txs || []).forEach(function (t) {
      if (t.kind !== 'in' || (t.semok !== SEMOK_COPAY && t.semok !== SEMOK_MEAL)) return;
      var who = String(t.desc || '').replace(/본인부담금|식재료비|식비|[\s\-()0-9]/g, '');
      var k = t.date + '|' + t.bankbookId + '|' + who, g = groups[k] || (groups[k] = { date: t.date, desc: who, c: 0, m: 0 });
      if (t.semok === SEMOK_COPAY) g.c += num(t.amount); else g.m += num(t.amount);
    });
    var r = { n: 0, found: 0, same: 0 }, used = {};
    var ds = (pays || []).map(function (p) { return dayNum(p.date); }).filter(function (x) { return !isNaN(x); });
    var lo = ds.length ? Math.min.apply(null, ds) - 15 : 0, hi = ds.length ? Math.max.apply(null, ds) : -1;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], gd = dayNum(g.date); if (gd < lo || gd > hi) return;
      r.n++;
      var f = findPay({ kind: 'in', amount: g.c + g.m, date: g.date, desc: g.desc }, pays, used); if (!f) return;
      used[f.i] = 1; r.found++;
      if (num(f.pay.copay) === g.c && num(f.pay.meal) === g.m) r.same++;
    });
    return r;
  }

  /** CSV (수식 주입 방지 포함) */
  function toCSV(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var s = c == null ? '' : String(c);
        if (/^[=+\-@\t\r]/.test(s) && !/^-?[\d,.]+$/.test(s)) s = "'" + s;
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  /** 엑셀 표(2차원 배열)에서 머리글 행을 찾아 객체 배열로 바꿈 */
  function tableToObjects(rows, mustHave) {
    var hi = -1;
    for (var i = 0; i < Math.min(rows.length, 30); i++) {
      var line = (rows[i] || []).map(function (c) { return String(c == null ? '' : c).replace(/\s/g, ''); });
      if (mustHave.every(function (m) { return line.some(function (c) { return m.split('|').some(function (x) { return c.indexOf(x) >= 0; }); }); })) { hi = i; break; }
    }
    if (hi < 0) return null;
    var head = rows[hi].map(function (c) { return String(c == null ? '' : c).replace(/\s/g, ''); });
    var out = [];
    for (var k = hi + 1; k < rows.length; k++) {
      var r = rows[k] || [];
      if (!r.some(function (c) { return String(c == null ? '' : c).trim(); })) continue;
      var o = {};
      head.forEach(function (h, idx) { if (h) o[h] = r[idx]; });
      out.push(o);
    }
    return { head: head, rows: out };
  }
  function pick(o, names) {
    var keys = Object.keys(o);
    for (var i = 0; i < names.length; i++) {
      for (var j = 0; j < keys.length; j++) if (keys[j] === names[i]) return o[keys[j]];
    }
    for (i = 0; i < names.length; i++) {
      for (j = 0; j < keys.length; j++) if (keys[j].indexOf(names[i]) >= 0) return o[keys[j]];
    }
    return undefined;
  }
  /** 날짜 문자열 정규화 → YYYY-MM-DD (엑셀 일련번호 포함) */
  function normDate(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      var d = new Date(Math.round((v - 25569) * 86400000));
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    }
    var m = String(v).match(/(\d{4})[.\-\/년\s]*(\d{1,2})[.\-\/월\s]*(\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = String(v).match(/^(\d{4})(\d{2})(\d{2})/);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : '';
  }
  function normTime(v) {
    if (typeof v === 'number') { var fr = v % 1; if (!fr) return ''; var mins = Math.round(fr * 1440); return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60); }
    var m = String(v || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) return pad(m[1]) + ':' + m[2] + (m[3] ? ':' + m[3] : '');
    m = String(v || '').match(/^(\d{2})(\d{2})(\d{2})?$/);
    return m ? m[1] + ':' + m[2] + (m[3] ? ':' + m[3] : '') : '';
  }

  /** 주민번호 → 만 나이 */
  function ageFromRrn(rrn, onDate) {
    var m = String(rrn || '').replace(/\D/g, '');
    if (m.length < 7) return null;
    var g = m[6], cent = (g === '1' || g === '2' || g === '5' || g === '6') ? 1900 : (g === '9' || g === '0') ? 1800 : 2000;
    var y = cent + Number(m.slice(0, 2)), mo = Number(m.slice(2, 4)), d = Number(m.slice(4, 6));
    var t = onDate ? new Date(onDate) : new Date();
    var age = t.getFullYear() - y;
    if (t.getMonth() + 1 < mo || (t.getMonth() + 1 === mo && t.getDate() < d)) age--;
    return age;
  }
  function maskRrn(rrn) {
    var m = String(rrn || '').replace(/\D/g, '');
    return m.length >= 7 ? m.slice(0, 6) + '-' + m[6] + '******' : (rrn || '');
  }

  var api = {
    GWAN: GWAN, HANG: HANG, MOK: MOK, SERVICES: SERVICES, FUNDS: FUNDS, POSITIONS: POSITIONS, COPAY_TYPES: COPAY_TYPES, GRADES: GRADES, BANKS: BANKS,
    DEFAULT_RATES: DEFAULT_RATES,
    semokInfo: semokInfo, semoks: semoks,
    calcSalary: calcSalary, calcSeverance: calcSeverance, calcCopay: calcCopay,
    cashbook: cashbook, sumBySemok: sumBySemok, monthlyBySemok: monthlyBySemok, settlement: settlement,
    classify: classify, trainGuesser: trainGuesser, guessSemok: guessSemok, hopeKey: hopeKey, findTransfers: findTransfers, isTransfer: isTransfer, SEMOK_TR_IN: SEMOK_TR_IN, SEMOK_TR_OUT: SEMOK_TR_OUT, hopeVouchers: hopeVouchers, trainHope: trainHope, guessHope: guessHope, matchHope: matchHope, backtestHope: backtestHope, HOPE_CONTRA_BASE: HOPE_CONTRA_BASE, backtestGuesser: backtestGuesser, findPay: findPay, paySplit: paySplit, backtestPaySplit: backtestPaySplit, isCarry: isCarry, cashDelta: cashDelta, semokFromText: semokFromText, copayTypeFromText: copayTypeFromText, toCSV: toCSV, tableToObjects: tableToObjects, pick: pick, normDate: normDate, normTime: normTime,
    ageFromRrn: ageFromRrn, maskRrn: maskRrn,
    floor10: floor10, num: num, won: won, pad: pad, sortTx: sortTx
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(this);
