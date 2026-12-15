/*
 * 급여 관리(시급제 / 월급제), 급여 대장, 인건비 비율
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  var sel = { y: new Date().getFullYear(), m: new Date().getMonth() + 1, emp: { 시급: '', 월급: '' } };
  function mk() { return sel.y + '-' + C.pad(sel.m); }
  function pr(key) { key = key || mk(); return st().payrolls[key] || (st().payrolls[key] = { closed: false, rows: {} }); }
  function empType(e) { return (e.pay && e.pay.type) || defaultType(e); }
  function defaultType(e) { return /요양보호사/.test(e.posi || '') && /방문/.test(e.srv || '') ? '시급' : '월급'; }
  function ensurePay(e) {
    if (!e.pay) e.pay = {};
    var p = e.pay, d = { type: defaultType(e), allowanceMode: '수당별도', baseWage: e.pay.type === '월급' || defaultType(e) === '월급' ? 0 : 10700, otPct: 50, nightPct: 50, deepPct: 50, holidayPct: 50, publicPct: 50, extraPct: 0, weeklyPerHour: 2140, annualPerHour: 615, cost: '직접비', ins: { pension: true, health: true, employment: true, industrial: true }, severance: true, nonTaxHourly: false, workType: '주간근무' };
    Object.keys(d).forEach(function (k) { if (p[k] === undefined) p[k] = d[k]; });
    return p;
  }
  function activeIn(e, key) {
    var end = U.monthEnd(key), start = key + '-01';
    return (!e.workStart || e.workStart <= end) && (e.status !== '퇴사' || !e.workEnd || e.workEnd >= start);
  }
  function rowOf(key, e) { var p = pr(key); return p.rows[e.id] || (p.rows[e.id] = { work: {}, manual: {} }); }
  function calc(e, key) {
    var r = rowOf(key, e);
    var age = C.ageFromRrn(e.rrn, key + '-01');
    return C.calcSalary(ensurePay(e), r.work, r.manual, st().rates, { age: age });
  }

  // 서비스 기록(공단 청구상세)에서 요양보호사별 근무시간 합계
  function serviceHours(e, key) {
    var w = { total: 0, care: 0, familyCare: 0, bath: 0, familyBath: 0, nurse: 0, familyNurse: 0, night: 0, deepNight: 0, holiday: 0, publicHoliday: 0, days: {} };
    st().services.forEach(function (s) {
      if (s.caregiver !== e.name || (s.date || '').slice(0, 7) !== key) return;
      var h = num(s.minutes) / 60, fam = /가족/.test(s.service + s.feeName);
      if (/목욕/.test(s.service)) w[fam ? 'familyBath' : 'bath'] += h;
      else if (/간호/.test(s.service)) w[fam ? 'familyNurse' : 'nurse'] += h;
      else w[fam ? 'familyCare' : 'care'] += h;
      w.total += h; w.night += num(s.night) / 60; w.deepNight += num(s.deep) / 60; w.holiday += num(s.weekend) / 60; w.publicHoliday += num(s.holiday) / 60;
      w.days[s.date] = 1;
    });
    Object.keys(w).forEach(function (k) { if (typeof w[k] === 'number') w[k] = Math.round(w[k] * 100) / 100; });
    w.workDays = Object.keys(w.days).length; delete w.days;
    return w;
  }

  // =====================================================
  // 급여 관리 화면 (type: 시급 / 월급)
  // =====================================================
  function salaryPage(type) {
    var key = mk(), p = pr(key);
    var emps = st().employees.filter(function (e) { return empType(e) === type && activeIn(e, key); });
    var inMonth = emps.filter(function (e) { return !(p.removed || {})[e.id]; });
    var cur = inMonth.find(function (e) { return e.id === sel.emp[type]; }) || inMonth[0];
    if (cur) sel.emp[type] = cur.id;
    var h = '<div class="page-title"><h2>급여관리 <small class="red">' + (type === '월급' ? '월급제' : '시급제') + '</small></h2></div>' +
      '<h4>' + sel.y + '년 ' + C.pad(sel.m) + '월 급여관리 (' + inMonth.length + '명)' + (p.closed ? ' <span class="tag-ok">마감</span>' : '') + '</h4>' +
      '<div class="srch"><button class="btn btn-danger btn-sm" data-act="sal-remove" data-t="' + type + '">삭제</button><button class="btn btn-primary btn-sm" data-act="sal-addemp" data-t="' + type + '">직원추가</button>' +
      '<button class="btn btn-default btn-sm" data-act="sal-items">과세항목추가/수정</button>' +
      '<select id="salY">' + U.yearOpts(sel.y) + '</select><select id="salM">' + U.monthOpts(sel.m) + '</select><button class="btn btn-info btn-sm" data-act="sal-go">검색</button>' +
      '<span class="grow"></span>세율적용년도 <select disabled><option>' + sel.y + ' 년</option></select></div>';
    h += '<div class="sal-wrap"><div class="sal-list"><table class="grid small"><thead><tr><th><input type="checkbox" class="chk-all" data-group="sal-ck"></th><th>성명(입사일)</th><th>급여<br>구분</th><th>직원유형</th></tr></thead><tbody>';
    if (!inMonth.length) h += '<tr><td colspan="4" class="empty">' + type + '제 직원이 없습니다.<br>[직원 관리]에서 직원을 등록하고 급여 구분을 고르세요.</td></tr>';
    inMonth.forEach(function (e) {
      h += '<tr class="' + (cur && cur.id === e.id ? 'sel' : '') + '"><td><input type="checkbox" class="sal-ck" value="' + e.id + '"></td><td><button class="link" data-act="sal-pick" data-t="' + type + '" data-id="' + e.id + '">' + esc(e.name) + '(' + esc((e.workStart || '-').replace(/-/g, '.')) + ')</button></td><td class="c">' + (type === '월급' ? (ensurePay(e).workType === '교대근무' ? '교대' : '주간') : '시급') + '</td><td>' + esc(e.posi) + '</td></tr>';
    });
    h += '</tbody></table></div><div class="sal-main">' + (cur ? empSheet(cur, key, type, p.closed) : '<p class="empty">직원을 고르세요.</p>') + '</div></div>';
    return h;
  }

  function cell(label, k, val, opt) {
    opt = opt || {};
    return '<th>' + (opt.check !== undefined ? '<label><input type="checkbox" class="sal-man-ck" data-k="' + k + '"' + (opt.check ? ' checked' : '') + opt.ro + '>' + label + '</label>' : label) + '</th>' +
      '<td><input class="money sal-man" data-k="' + k + '" value="' + won(val) + '"' + (opt.readonly ? ' readonly' : '') + opt.ro + '></td>';
  }

  function empSheet(e, key, type, closed) {
    var pay = ensurePay(e), r = rowOf(key, e), c = calc(e, key), ro = closed ? ' disabled' : '';
    var w = r.work, m = r.manual;
    var man = function (k) { return m[k] !== undefined; };
    var age = C.ageFromRrn(e.rrn);
    var h = '<div class="sal-grid"><div class="sal-mid"><table class="form-grid"><tr><th>성명</th><td class="b">' + esc(e.name) + '</td><th>생년월일</th><td>' + esc(String(e.rrn || '').replace(/\D/g, '').slice(0, 6)) + (age != null ? ' (' + age + '세)' : '') + '</td></tr></table>' +
      '<div class="bar"><button class="btn btn-default btn-xs" data-act="sal-svc" data-id="' + e.id + '"' + (type === '월급' ? ' style="display:none"' : '') + '>서비스 내역</button>' + (type === '월급' ? '<button class="btn btn-default btn-xs" data-act="sal-bulk-work"' + ro + '>근로내역 일괄적용</button>' : '') +
      '<span class="grow"></span><button class="btn btn-danger btn-sm" data-act="sal-save"' + ro + '>급여저장</button><button class="btn btn-warning btn-sm" data-act="sal-close">' + (closed ? '급여마감취소' : '급여마감') + '</button></div>' +
      '<table class="pay-sheet"><tr class="hl"><th>급여총액</th><td class="r b">' + won(c.gross) + '</td><th>실지급액</th><td class="r b">' + won(c.net) + '</td></tr>' +
      '<tr class="sub"><th colspan="3">과세항목/합계</th><td class="r">' + won(c.taxable) + '</td></tr>' +
      '<tr><th>기본급</th><td><input class="money" readonly value="' + won(c.basic) + '"></td><th>주휴수당</th><td><input class="money" readonly value="' + won(c.weekly) + '"></td></tr>' +
      '<tr><th>연차수당</th><td><input class="money" readonly value="' + won(c.annual) + '"></td><th>연장수당</th><td><input class="money" readonly value="' + won(c.overtime) + '"></td></tr>' +
      '<tr><th>야간수당</th><td><input class="money" readonly value="' + won(c.night) + '"></td><th>휴일수당</th><td><input class="money" readonly value="' + won(c.holiday) + '"></td></tr>' +
      '<tr>' + cell('중증가산', 'severe', c.severe, { ro: ro }) + cell('간호가산', 'nurseAdd', c.nurseAdd, { ro: ro }) + '</tr>' +
      '<tr>' + cell('근속교육수당', 'tenure', c.tenure, { ro: ro }) + cell('선임/처우/취약', 'senior', c.senior, { ro: ro }) + '</tr>' +
      '<tr>' + cell('직책수당', 'position', c.position, { ro: ro }) + cell('특별수당', 'special', c.special, { ro: ro }) + '</tr>' +
      (type === '월급' ? '<tr><th>추가가산수당</th><td><input class="money" readonly value="' + won(c.extraAdd) + '"></td><th></th><td></td></tr>' : '') +
      '<tr>' + cell('기타수당', 'etc1', c.etc1, { ro: ro }) + cell('기타수당2', 'etc2', c.etc2, { ro: ro }) + '</tr>' +
      '<tr class="sub"><th colspan="3">비과세항목/합계</th><td class="r">' + won(c.nonTaxable) + '</td></tr>' +
      '<tr>' + cell('식대', 'meal', c.meal, { ro: ro }) + cell('자가운전보조', 'car', c.car, { ro: ro }) + '</tr>' +
      '<tr>' + cell('육아수당', 'child', c.child, { ro: ro }) + '<th>야간수당비과세</th><td><input class="money" readonly value="' + won(c.nightNonTax) + '"></td></tr>' +
      '<tr>' + cell('기타비과세', 'etcNonTax', c.etcNonTax, { ro: ro }) + '<th></th><td></td></tr>' +
      '<tr class="sub"><th colspan="3">공제내역/합계</th><td class="r">' + won(c.deductions) + '</td></tr>' +
      '<tr><th>국민연금</th><td><input class="money" readonly value="' + won(c.pension) + '"></td><th>고용보험</th><td><input class="money" readonly value="' + won(c.employment) + '"></td></tr>' +
      '<tr><th>건강보험</th><td><input class="money" readonly value="' + won(c.health) + '"></td><th>장기요양</th><td><input class="money" readonly value="' + won(c.ltc) + '"></td></tr>' +
      '<tr>' + cell('소득세', 'incomeTax', c.incomeTax, { ro: ro }) + '<th>주민세</th><td><input class="money" readonly value="' + won(c.localTax) + '"></td></tr>' +
      '<tr>' + cell('본인부담금', 'copayDeduct', c.copayDeduct, { ro: ro }) + cell('식비공제', 'mealDeduct', c.mealDeduct, { ro: ro }) + '</tr>' +
      '<tr>' + cell('중중/근속/교육', 'dedTenure', c.dedTenure, { ro: ro }) + cell('선임/처우/취약', 'dedSenior', c.dedSenior, { ro: ro }) + '</tr>' +
      '<tr>' + cell('기타공제', 'dedEtc', c.dedEtc, { ro: ro }) + '<th>퇴직적립금</th><td><input class="money" readonly value="' + won(c.retireReserve) + '"></td></tr></table>' +
      '<p class="hint">사업주 부담 4대보험(산재 포함): <b>' + won(c.employerShare) + '원</b> · 소득세는 국세청 간이세액표 금액을 넣어 주세요.</p></div>';

    // 오른쪽: 근로 / 설정
    var wf = function (k, unit) { return '<td><input class="sal-work money w60" data-k="' + k + '" value="' + (w[k] !== undefined ? w[k] : '') + '"' + ro + '>' + (unit || '') + '</td>'; };
    h += '<div class="sal-right"><table class="grid work"><thead><tr><th>근로일</th><th>총</th><th>연장</th><th>야간</th><th>심야</th><th>휴일</th><th>공휴일</th>' + (type === '월급' ? '<th>추가가산</th>' : '') + '</tr></thead><tbody><tr>' +
      wf('workDays') + wf('total') + wf('overtime') + wf('night') + wf('deepNight') + wf('holiday') + wf('publicHoliday') + (type === '월급' ? wf('extra') : '') + '</tr></tbody></table>';
    if (type === '시급') {
      h += '<table class="grid work"><thead><tr><th>요양</th><th>가족 요양</th><th>목욕</th><th>가족 목욕</th><th>간호</th><th>가족 간호</th><th>통상시급</th></tr></thead><tbody><tr>' +
        wf('care') + wf('familyCare') + wf('bath') + wf('familyBath') + wf('nurse') + wf('familyNurse') + '<td class="r">' + won(pay.baseWage) + '</td></tr></tbody></table>' +
        '<div class="bar"><button class="btn btn-default btn-xs" data-act="sal-fill" data-id="' + e.id + '"' + ro + '>일정관리(공단 청구상세)에서 근무시간 불러오기</button></div>';
    }
    var rd = function (name, val, list) { return list.map(function (x) { return '<label><input type="radio" class="sal-set" data-k="' + name + '" name="set_' + name + '" value="' + x + '"' + (pay[name] === x ? ' checked' : '') + '>' + x + '</label>'; }).join(' '); };
    var sf = function (k, unit, cls) { return '<input class="sal-set money ' + (cls || 'w80') + '" data-k="' + k + '" value="' + (pay[k] !== undefined && pay[k] !== '' ? (typeof pay[k] === 'number' && pay[k] >= 1000 ? won(pay[k]) : pay[k]) : '') + '"> ' + (unit || ''); };
    var ck = function (path, label) { var v = path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, pay); return '<label><input type="checkbox" class="sal-set" data-k="' + path + '"' + (v ? ' checked' : '') + '>' + label + '</label>'; };
    h += '<table class="set">' +
      (type === '시급'
        ? '<tr><th>지급방식</th><td>' + rd('type', pay.type, ['시급', '월급']) + ' &nbsp; ' + rd('allowanceMode', pay.allowanceMode, ['수당별도', '포괄']) + '</td><th>기준 시급</th><td>' + sf('baseWage', '원') + '</td></tr>'
        : '<tr><th>지급방식</th><td>' + rd('type', pay.type, ['시급', '월급']) + ' &nbsp; 직·간접비 ' + rd('cost', pay.cost, ['직접비', '간접비']) + '</td><th>통상시급</th><td>' + sf('ordinaryHourly', '원') + '</td></tr>' +
          '<tr><th>주간·교대</th><td>' + rd('workType', pay.workType, ['주간근무', '교대근무']) + '</td><th>기준 급여</th><td>' + sf('baseWage', '원', 'w110') + '</td></tr>') +
      '<tr><th>기본급 설정<br><small>※ 시간당 설정</small></th><td colspan="3">연장 ' + sf('otPct', '%', 'w50') + ' 야간 ' + sf('nightPct', '%', 'w50') + ' 휴일 ' + sf('holidayPct', '%', 'w50') + (type === '월급' ? ' 가산 ' + sf('extraPct', '%', 'w50') : '') + '</td></tr>' +
      (type === '시급'
        ? '<tr><th>주휴수당(시간당)</th><td>' + sf('weeklyPerHour', '원') + '</td><th>연차수당(시간당)</th><td>' + sf('annualPerHour', '원') + '</td></tr>' +
          '<tr><th>직·간접비</th><td colspan="3">' + rd('cost', pay.cost, ['직접비', '간접비']) + '</td></tr>' +
          '<tr><th rowspan="2">서비스 설정</th><td colspan="3">방문요양시급 ' + sf('careWage', '원') + ' 방문목욕시급 ' + sf('bathWage', '원') + ' 방문간호시급 ' + sf('nurseWage', '원') + '</td></tr>' +
          '<tr><td colspan="3">가족요양시급 ' + sf('familyCareWage', '원') + ' 가족목욕시급 ' + sf('familyBathWage', '원') + ' 가족간호시급 ' + sf('familyNurseWage', '원') + '</td></tr>'
        : '<tr><th>중간 입/퇴사자</th><td colspan="3">1일임금 <input class="sal-man money w90" data-k="midDaily" value="' + won(m.midDaily || 0) + '"' + ro + '> 근무일수 <input class="sal-man money w50" data-k="midDays" value="' + (m.midDays || '') + '"' + ro + '> <small>(입력하면 기본급 = 1일임금 × 근무일수)</small></td></tr>') +
      '<tr><th>비과세 설정<br>' + ck('nonTaxHourly', '<small>시간당</small>') + '</th><td colspan="3">식대 ' + sf('meal', '원') + ' 자가운전보조금 ' + sf('car', '원') + ' 육아수당 ' + sf('child', '원') + '</td></tr>' +
      '<tr><th>전환수당</th><td colspan="3">' + ck('convertOvertime', '연장수당전환') + ' ' + ck('convertNight', '야간수당전환') + ' ' + ck('convertHoliday', '휴일수당전환') + ' &nbsp; 기타비과세 ' + sf('etcNonTax', '원') + '</td></tr>' +
      '<tr><th rowspan="3">공제설정</th><td colspan="3">국민연금 보수월액 ' + sf('pensionBase', '원', 'w110') + ' <small>(비우면 그 달 과세 급여)</small></td></tr>' +
      '<tr><td colspan="3">' + ck('ins.health', '건강보험') + ' 감면 ' + sf('ins.healthReduce', '%', 'w50') + ' &nbsp; ' + ck('ins.pension', '국민연금') + ' 두루누리 ' + sf('ins.pensionDurunuri', '%', 'w50') + '</td></tr>' +
      '<tr><td colspan="3">' + ck('ins.industrial', '산재보험') + ' &nbsp; ' + ck('ins.employment', '고용보험') + ' 두루누리 ' + sf('ins.employmentDurunuri', '%', 'w50') + ' &nbsp; ' + ck('ins.over65', '고용보험 65세 이후 가입자') + ' &nbsp; ' + ck('copayDeduct', '본인부담금 공제') + '</td></tr>' +
      '<tr><th>퇴직금</th><td colspan="3"><label><input type="radio" class="sal-set" data-k="severance" name="set_sev" value="1"' + (pay.severance !== false ? ' checked' : '') + '>지급</label> <label><input type="radio" class="sal-set" data-k="severance" name="set_sev" value=""' + (pay.severance === false ? ' checked' : '') + '>미지급</label></td></tr>' +
      '<tr><th>급여계좌</th><td colspan="3">' + esc((e.bank || '') + ' ' + (e.account || '') + ' ' + (e.holder || '')) + ' <small>(직원 관리에서 수정)</small></td></tr>' +
      '<tr><th>메모</th><td colspan="3"><input class="sal-set" data-k="memo" value="' + esc(pay.memo || '') + '"></td></tr></table></div></div>';
    return h;
  }

  function salaryAfter(type) {
    return function (root) {
      root.querySelectorAll('.chk-all').forEach(function (c) { c.addEventListener('change', function () { root.querySelectorAll('.' + c.dataset.group).forEach(function (x) { x.checked = c.checked; }); }); });
      var cur = st().employees.find(function (e) { return e.id === sel.emp[type]; });
      if (!cur) return;
      var key = mk(), r = rowOf(key, cur), pay = ensurePay(cur);
      root.querySelectorAll('.sal-work').forEach(function (inp) {
        inp.addEventListener('change', function () { r.work[inp.dataset.k] = inp.value === '' ? undefined : num(inp.value); U.commit(); });
      });
      root.querySelectorAll('.sal-man').forEach(function (inp) {
        inp.addEventListener('change', function () { r.manual[inp.dataset.k] = num(inp.value); U.commit(); });
      });
      root.querySelectorAll('.sal-set').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var path = inp.dataset.k.split('.'), o = pay;
          for (var i = 0; i < path.length - 1; i++) o = o[path[i]] || (o[path[i]] = {});
          var k = path[path.length - 1], v;
          if (inp.type === 'checkbox') v = inp.checked;
          else if (inp.type === 'radio') v = k === 'severance' ? !!inp.value : inp.value;
          else v = k === 'memo' ? inp.value : (inp.value === '' ? '' : num(inp.value));
          o[k] = v;
          U.commit(k === 'type' ? cur.name + ' 님을 ' + v + '제로 옮겼습니다.' : '');
        });
      });
    };
  }
  ['시급', '월급'].forEach(function (type) {
    U.page(type === '시급' ? 'salary/hourly' : 'salary/monthly', { title: '급여관리(' + type + ')', render: function () { return salaryPage(type); }, after: salaryAfter(type) });
  });
  U.act('sal-go', function () { sel.y = Number(document.getElementById('salY').value); sel.m = Number(document.getElementById('salM').value); U.render(); });
  U.act('sal-pick', function (el) { sel.emp[el.dataset.t] = el.dataset.id; U.render(); });
  U.act('sal-save', function () { S.save(); U.toast('급여를 저장했습니다.'); });
  U.act('sal-close', function () { var p = pr(); p.closed = !p.closed; U.commit(p.closed ? sel.y + '년 ' + sel.m + '월 급여를 마감했습니다.' : '마감을 취소했습니다.'); });
  U.act('sal-remove', function () {
    var ids = Array.prototype.map.call(document.querySelectorAll('.sal-ck:checked'), function (c) { return c.value; });
    if (!ids.length) { U.toast('이 달 급여에서 뺄 직원을 체크하세요.'); return; }
    if (!confirm(ids.length + '명을 이 달 급여 목록에서 뺄까요?')) return;
    var p = pr(); p.removed = p.removed || {}; ids.forEach(function (id) { p.removed[id] = true; delete p.rows[id]; }); U.commit();
  });
  U.act('sal-addemp', function (el) {
    var p = pr(), removed = Object.keys(p.removed || {});
    if (!removed.length) { U.toast('이 달 목록에서 뺀 직원이 없습니다. 새 직원은 [직원 관리 > 등록]에서 추가하세요.'); return; }
    removed.forEach(function (id) { delete p.removed[id]; }); U.commit('뺐던 직원을 다시 넣었습니다.');
  });
  U.act('sal-items', function () { alert('과세 수당은 중증가산·간호가산·근속교육·선임/처우/취약·직책·특별·기타수당1·2 칸에 금액을 넣으면 됩니다.\n매달 같은 금액이면 [직원 관리]에서 직원을 열어 "고정 수당"에 넣어 두세요.'); });
  U.act('sal-fill', function (el) {
    var e = st().employees.find(function (x) { return x.id === el.dataset.id; });
    var w = serviceHours(e, mk());
    if (!w.total) { alert(mk() + ' 에 "' + e.name + '" 이름으로 올라온 서비스 기록이 없습니다.\n[일정 관리 > 일정관리]에서 공단 청구상세 파일을 먼저 올려 주세요.'); return; }
    var r = rowOf(mk(), e); Object.assign(r.work, w); U.commit('서비스 기록에서 근무시간을 불러왔습니다. (총 ' + w.total + '시간)');
  });
  U.act('sal-svc', function (el) {
    var e = st().employees.find(function (x) { return x.id === el.dataset.id; });
    var list = st().services.filter(function (s) { return s.caregiver === e.name && (s.date || '').slice(0, 7) === mk(); });
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg wide"><h3>' + esc(e.name) + ' ' + mk() + ' 서비스 내역 (' + list.length + '건)</h3><div class="scroll-y"><table class="grid small"><thead><tr><th>일자</th><th>수급자</th><th>시작</th><th>종료</th><th>서비스</th><th>분</th><th>야간</th><th>심야</th><th>주말</th><th>공휴일</th></tr></thead><tbody>' +
      list.map(function (s) { return '<tr><td>' + s.date + '</td><td>' + esc(s.recipName) + '</td><td>' + esc(s.start) + '</td><td>' + esc(s.end) + '</td><td>' + esc(s.service) + '</td><td class="r">' + num(s.minutes) + '</td><td class="r">' + num(s.night) + '</td><td class="r">' + num(s.deep) + '</td><td class="r">' + num(s.weekend) + '</td><td class="r">' + num(s.holiday) + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="dlg-btns"><button class="btn btn-default">닫기</button></div></form>';
    dlg.onclose = null; dlg.showModal();
  });
  U.act('sal-bulk-work', function () {
    var v = prompt('이 달 월급제 직원 모두에게 같은 근로일수와 총 근로시간을 넣습니다.\n"근로일,총시간" 형식으로 입력하세요. 예: 22,209', '22,209');
    if (!v) return; var p = v.split(',');
    st().employees.filter(function (e) { return empType(e) === '월급' && activeIn(e, mk()); }).forEach(function (e) { var r = rowOf(mk(), e); r.work.workDays = num(p[0]); r.work.total = num(p[1]); });
    U.commit('일괄 적용했습니다.');
  });

  // =====================================================
  // 급여 대장
  // =====================================================
  var payrollSrv = '';
  var LEDGER_COLS = [
    ['과세', [['basic', 'weekly', 'annual'], ['overtime', 'night', 'holiday'], ['severe', 'nurseAdd', 'tenure'], ['senior', 'position', 'special'], ['etc1', 'etc2', 'extraAdd']]],
    ['비과세', [['meal', 'car', 'child'], ['nightNonTax', 'etcNonTax', '']]],
    ['공제', [['pension', 'health', 'incomeTax'], ['employment', 'ltc', 'localTax'], ['copayDeduct', 'mealDeduct', 'dedTenure'], ['dedSenior', 'dedEtc', '']]],
    ['부분합', [['taxable', 'nonTaxable', 'deductions']]],
    ['급여', [['gross', 'net', 'retireReserve']]]
  ];
  var LABEL = { basic: '기본급', weekly: '주휴수당', annual: '연차수당', overtime: '연장수당', night: '야간수당', holiday: '휴일수당', severe: '중증가산수당', nurseAdd: '간호가산', tenure: '근속교육수당', senior: '선임/처우/취약', position: '직책수당', special: '특별수당', etc1: '기타수당', etc2: '기타수당2', extraAdd: '추가가산', meal: '식대', car: '자가운전보조', child: '육아수당', nightNonTax: '전환수당', etcNonTax: '기타비과세', pension: '국민연금', health: '건강보험', incomeTax: '소득세', employment: '고용보험', ltc: '장기요양', localTax: '주민세', copayDeduct: '본인부담금', mealDeduct: '식비공제', dedTenure: '중중/근속/교육', dedSenior: '선임/처우/취약', dedEtc: '기타공제', taxable: '과세합', nonTaxable: '비과세합', deductions: '공제합', gross: '급여', net: '실지급액', retireReserve: '퇴직적립금' };
  function ledgerRows(type, key) {
    var p = pr(key);
    return st().employees.filter(function (e) { return empType(e) === type && activeIn(e, key) && !(p.removed || {})[e.id] && (!payrollSrv || e.srv === payrollSrv); })
      .map(function (e) { return { e: e, c: calc(e, key) }; });
  }
  function payrollPage(type) {
    var key = mk(), rows = ledgerRows(type, key);
    var h = U.title('급여 대장', type === '월급' ? '월급제' : '시급제') + '<div class="bar right">' + C.SERVICES.map(function (s) { return '<button class="btn btn-xs' + (payrollSrv === s ? ' btn-primary' : '') + '" data-act="pl-srv" data-s="' + s + '">' + s + '</button>'; }).join('') + '<button class="btn btn-xs" data-act="pl-srv" data-s="">전체</button></div>' +
      '<div class="srch"><select id="plY">' + U.yearOpts(sel.y) + '</select><select id="plM">' + U.monthOpts(sel.m) + '</select><button class="btn btn-warning btn-sm" data-act="pl-go">검색</button><span class="grow"></span>' +
      '<button class="btn btn-danger btn-sm" data-act="pl-slip" data-t="' + type + '">급여명세서 인쇄</button><button class="btn btn-success btn-sm" data-act="pl-x" data-t="' + type + '">급여대장 엑셀</button><button class="btn btn-success btn-sm" data-act="pl-x" data-t="' + type + '" data-nosev="1">급여대장 엑셀(퇴직금X)</button>' +
      '<button class="btn btn-success btn-sm" data-act="pl-year" data-t="' + type + '">급여내역(년) 엑셀</button><button class="btn btn-default btn-sm" data-act="pl-print" data-t="' + type + '">인쇄</button></div>';
    h += '<div class="scroll-x"><table class="grid ledger3"><thead><tr><th rowspan="4"><input type="checkbox"></th><th rowspan="4">No</th><th rowspan="4">이름<br>(생년월일)</th>';
    LEDGER_COLS.forEach(function (g) { h += '<th colspan="' + g[1].length + '">' + g[0] + '</th>'; });
    h += '</tr>';
    for (var line = 0; line < 3; line++) {
      h += '<tr>'; LEDGER_COLS.forEach(function (g) { g[1].forEach(function (col) { h += '<th>' + (LABEL[col[line]] || '') + '</th>'; }); }); h += '</tr>';
    }
    h += '</thead><tbody>';
    var T = {};
    rows.forEach(function (x, i) {
      for (var line = 0; line < 3; line++) {
        h += '<tr class="' + (line === 2 ? 'grp-end' : '') + '">' + (line === 0 ? '<td rowspan="3" class="c"><input type="checkbox"></td><td rowspan="3" class="c">' + (i + 1) + '</td><td rowspan="3" class="c"><b>' + esc(x.e.name) + '</b><br>(' + esc(String(x.e.rrn || '').replace(/\D/g, '').slice(0, 6)) + ')</td>' : '');
        LEDGER_COLS.forEach(function (g) { g[1].forEach(function (col) { var k = col[line]; if (k) T[k] = (T[k] || 0) + num(x.c[k]); h += '<td class="r' + (g[0] === '급여' ? ' b' : '') + '">' + (k ? won(x.c[k]) : '') + '</td>'; }); });
        h += '</tr>';
      }
    });
    if (rows.length) {
      for (var l2 = 0; l2 < 3; l2++) {
        h += '<tr class="total">' + (l2 === 0 ? '<td colspan="3" rowspan="3" class="c">합계 (' + rows.length + '명)</td>' : '');
        LEDGER_COLS.forEach(function (g) { g[1].forEach(function (col) { h += '<td class="r">' + (col[l2] ? won(T[col[l2]]) : '') + '</td>'; }); });
        h += '</tr>';
      }
    } else h += '<tr><td colspan="20" class="empty">이 달 ' + type + '제 급여 자료가 없습니다. [급여 관리]에서 먼저 계산하세요.</td></tr>';
    return h + '</tbody></table></div>';
  }
  U.page('salary/payroll', { title: '급여 대장', render: function () { return payrollPage('시급'); } });
  U.page('salary/smpayroll', { title: '급여 대장(월급)', render: function () { return payrollPage('월급'); } });
  U.act('pl-go', function () { sel.y = Number(document.getElementById('plY').value); sel.m = Number(document.getElementById('plM').value); U.render(); });
  U.act('pl-srv', function (el) { payrollSrv = el.dataset.s; U.render(); });
  function flatKeys() { var ks = []; LEDGER_COLS.forEach(function (g) { g[1].forEach(function (c) { c.forEach(function (k) { if (k && ks.indexOf(k) < 0) ks.push(k); }); }); }); return ks; }
  U.act('pl-x', function (el) {
    var ks = flatKeys().filter(function (k) { return !(el.dataset.nosev && k === 'retireReserve'); });
    var rows = [['이름', '생년월일', '직원유형'].concat(ks.map(function (k) { return LABEL[k]; }))];
    ledgerRows(el.dataset.t, mk()).forEach(function (x) { rows.push([x.e.name, String(x.e.rrn || '').slice(0, 6), x.e.posi].concat(ks.map(function (k) { return x.c[k]; }))); });
    U.csv('급여대장_' + mk() + '.csv', rows);
  });
  U.act('pl-year', function (el) {
    var rows = [['월', '이름', '과세합', '비과세합', '급여총액', '국민연금', '건강보험', '장기요양', '고용보험', '소득세', '주민세', '공제합', '실지급액', '사업주부담', '퇴직적립금']];
    for (var m = 1; m <= 12; m++) {
      var key = sel.y + '-' + C.pad(m); if (!st().payrolls[key]) continue;
      ledgerRows(el.dataset.t, key).forEach(function (x) { var c = x.c; rows.push([key, x.e.name, c.taxable, c.nonTaxable, c.gross, c.pension, c.health, c.ltc, c.employment, c.incomeTax, c.localTax, c.deductions, c.net, c.employerShare, c.retireReserve]); });
    }
    U.csv('급여내역_' + sel.y + '.csv', rows);
  });
  U.act('pl-print', function (el) {
    var main = document.querySelector('.ledger3'); if (!main) return;
    U.printWin('급여대장', '<h1>' + sel.y + '년 ' + sel.m + '월 급여대장</h1><div style="text-align:right">' + esc(st().company.name) + '</div>' + U.signBox(['담당', '시설장']) + main.outerHTML.replace(/<input[^>]*>/g, ''), true);
  });
  U.act('pl-slip', function (el) {
    var body = '';
    ledgerRows(el.dataset.t, mk()).forEach(function (x) {
      var c = x.c, row = function (a, b) { return '<tr><th>' + a + '</th><td class="r">' + won(b) + '</td></tr>'; };
      body += '<div class="pb"><h1>급 여 명 세 서</h1><p>' + sel.y + '년 ' + sel.m + '월 · ' + esc(st().company.name) + '</p><table><tr><th>성명</th><td>' + esc(x.e.name) + '</td><th>직종</th><td>' + esc(x.e.posi) + '</td></tr></table>' +
        '<table style="width:49%;float:left"><tr><th colspan="2">지급 내역</th></tr>' + ['basic', 'weekly', 'annual', 'overtime', 'night', 'holiday', 'severe', 'nurseAdd', 'tenure', 'senior', 'position', 'special', 'etc1', 'etc2', 'extraAdd', 'meal', 'car', 'child', 'nightNonTax', 'etcNonTax'].filter(function (k) { return num(c[k]); }).map(function (k) { return row(LABEL[k], c[k]); }).join('') + row('지급 합계', c.gross) + '</table>' +
        '<table style="width:49%;float:right"><tr><th colspan="2">공제 내역</th></tr>' + ['pension', 'health', 'ltc', 'employment', 'incomeTax', 'localTax', 'copayDeduct', 'mealDeduct', 'dedTenure', 'dedSenior', 'dedEtc'].filter(function (k) { return num(c[k]); }).map(function (k) { return row(LABEL[k], c[k]); }).join('') + row('공제 합계', c.deductions) + '</table><div class="clear"></div>' +
        '<table><tr><th>실 지급액</th><td class="r b" style="font-size:16px">' + won(c.net) + ' 원</td></tr></table>' +
        '<p style="font-size:11px">근무: ' + num(rowOf(mk(), x.e).work.total) + '시간 · 산출근거: 근로기준법에 따른 시간당 임금 및 가산율</p></div>';
    });
    if (body) U.printWin('급여명세서', body); else U.toast('명세서를 만들 직원이 없습니다.');
  });

  // =====================================================
  // 인건비 비율
  // =====================================================
  var STAFF_GROUPS = {
    '방문요양': ['사회복지사', '요양보호사'], '방문목욕': ['요양보호사'], '방문간호': ['간호사', '간호조무사', '치과위생사'],
    '주야간보호': ['사회복지사', '간호(조무)사', '물리(작업)치료사', '요양보호사'], '공동생활': ['사회복지사', '간호(조무)사', '물리(작업)치료사', '요양보호사'],
    '요양원': ['사회복지사', '간호(조무)사', '물리(작업)치료사', '요양보호사'], '단기보호': ['사회복지사', '간호(조무)사', '물리(작업)치료사', '요양보호사']
  };
  function groupOf(posi) {
    if (/사회복지사/.test(posi)) return '사회복지사';
    if (/요양보호사/.test(posi)) return '요양보호사';
    if (/간호/.test(posi)) return '간호(조무)사';
    if (/치료사/.test(posi)) return '물리(작업)치료사';
    if (/치과위생사/.test(posi)) return '치과위생사';
    return '';
  }
  var ratioMonth = new Date().getMonth() + 1;
  U.page('salary/ratio', {
    title: '인건비 비율',
    render: function () {
      var y = sel.y, key = y + '-' + C.pad(ratioMonth);
      var conf = (st().ratioInput = st().ratioInput || {})[key] || {};
      var h = U.title('인건비 비율') + '<p class="red">ⓘ 현재 페이지에 표시되는 인건비지급비율 자료는 참고용입니다. 권고비율은 보건복지부 고시 값을 확인해 넣어 주세요.</p>' +
        '<div class="srch"><select id="raY">' + U.yearOpts(y) + '</select>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<button class="btn btn-xs' + (m === ratioMonth ? ' btn-primary' : '') + '" data-act="ra-m" data-m="' + m + '">' + m + '월</button>'; }).join('') +
        '<span class="grow"></span><button class="btn btn-default btn-sm" data-act="ra-x">엑셀다운</button></div>' +
        '<div class="scroll-x"><table class="grid small ratio"><thead><tr><th>구분</th><th>장기요양<br>급여비용</th><th>공단<br>수가합</th><th class="red">가산금<br>(입력)</th><th>본인부담금</th><th class="red">제외금액<br>(입력)</th><th>권고총액</th><th>권고<br>비율(%)</th><th>지급총액</th><th>지급<br>비율</th><th>과부족</th><th>종사자<br>구분</th><th>실배치<br>인원</th><th>임금 총액</th><th>사회보험<br>기관부담금</th><th>퇴직<br>적립금</th></tr></thead><tbody>';
      var rowsX = [];
      Object.keys(STAFF_GROUPS).forEach(function (srv) {
        var cost = 0, copay = 0;
        st().services.forEach(function (s) { if ((s.date || '').slice(0, 7) === key && svcMatch(s.service, srv)) { cost += num(s.fee); copay += Math.floor(num(s.fee) * num(s.copayRate) / 100); } });
        var c = conf[srv] || {}, add = num(c.add), exc = num(c.exc), rate = num((st().laborRatio || {})[srv]);
        var base = cost + add - exc, rec = Math.round(base * rate / 100);
        var groups = STAFF_GROUPS[srv], paidTotal = 0, gl = [];
        groups.forEach(function (g) {
          var n = 0, wage = 0, ins = 0, sev = 0;
          st().employees.forEach(function (e) {
            if (e.srv !== srv || groupOf(e.posi || '') !== g || !activeIn(e, key) || !st().payrolls[key]) return;
            var x = calc(e, key); if (!x.gross) return;
            n++; wage += x.gross; ins += x.employerShare; sev += x.retireReserve;
          });
          paidTotal += wage + ins + sev; gl.push([g, n, wage, ins, sev]);
        });
        groups.forEach(function (g, i) {
          var L = gl[i];
          h += '<tr>' + (i === 0 ? '<td rowspan="' + groups.length + '" class="c b">' + srv + '</td><td rowspan="' + groups.length + '" class="r">' + won(cost) + '</td><td rowspan="' + groups.length + '" class="r">' + won(cost - copay) + '</td>' +
            '<td rowspan="' + groups.length + '"><input class="money w90 ra-in" data-s="' + srv + '" data-k="add" value="' + won(add) + '"></td><td rowspan="' + groups.length + '" class="r">' + won(copay) + '</td>' +
            '<td rowspan="' + groups.length + '"><input class="money w90 ra-in" data-s="' + srv + '" data-k="exc" value="' + won(exc) + '"></td><td rowspan="' + groups.length + '" class="r">' + won(rec) + '</td>' +
            '<td rowspan="' + groups.length + '"><input class="w50 r ra-rate" data-s="' + srv + '" value="' + (rate || '') + '"></td><td rowspan="' + groups.length + '" class="r">' + won(paidTotal) + '</td>' +
            '<td rowspan="' + groups.length + '" class="r">' + (base ? (Math.round(paidTotal / base * 1000) / 10) + '%' : '-') + '</td><td rowspan="' + groups.length + '" class="r ' + (paidTotal - rec < 0 ? 'out' : 'in') + '">' + won(paidTotal - rec) + '</td>' : '') +
            '<td>' + L[0] + '</td><td class="c">' + L[1] + '</td><td class="r">' + won(L[2]) + '</td><td class="r">' + won(L[3]) + '</td><td class="r">' + won(L[4]) + '</td></tr>';
          rowsX.push([srv, cost, cost - copay, add, copay, exc, rec, rate, paidTotal, L[0], L[1], L[2], L[3], L[4]]);
        });
      });
      RX = rowsX;
      return h + '</tbody></table></div><p class="hint">장기요양급여비용은 [일정 관리]에 올린 공단 청구상세의 수가 합계, 지급총액은 그 달 급여(사업주 4대보험·퇴직적립금 포함) 중 해당 서비스·직종 직원의 합계입니다. 직원의 서비스 유형과 직급이 맞게 들어가 있어야 합니다.</p>';
    },
    after: function (root) {
      root.querySelector('#raY').addEventListener('change', function (e) { sel.y = Number(e.target.value); U.render(); });
      var key = sel.y + '-' + C.pad(ratioMonth);
      root.querySelectorAll('.ra-in').forEach(function (inp) { inp.addEventListener('change', function () { var c = st().ratioInput[key] = st().ratioInput[key] || {}; (c[inp.dataset.s] = c[inp.dataset.s] || {})[inp.dataset.k] = num(inp.value); U.commit(); }); });
      root.querySelectorAll('.ra-rate').forEach(function (inp) { inp.addEventListener('change', function () { st().laborRatio = st().laborRatio || {}; st().laborRatio[inp.dataset.s] = num(inp.value); U.commit('권고비율을 저장했습니다.'); }); });
    }
  });
  var RX = [];
  function svcMatch(service, srv) {
    service = String(service || '');
    if (srv === '방문요양') return /요양/.test(service) && !/시설|공동|단기|주야|주간/.test(service);
    if (srv === '방문목욕') return /목욕/.test(service);
    if (srv === '방문간호') return /간호/.test(service);
    if (srv === '주야간보호') return /주야|주간/.test(service);
    if (srv === '단기보호') return /단기/.test(service);
    if (srv === '공동생활') return /공동/.test(service);
    if (srv === '요양원') return /시설/.test(service);
    return false;
  }
  U.act('ra-m', function (el) { ratioMonth = Number(el.dataset.m); U.render(); });
  U.act('ra-x', function () { U.csv('인건비비율_' + sel.y + '-' + C.pad(ratioMonth) + '.csv', [['구분', '장기요양급여비용', '공단수가합', '가산금', '본인부담금', '제외금액', '권고총액', '권고비율', '지급총액', '종사자구분', '실배치인원', '임금총액', '사회보험기관부담금', '퇴직적립금']].concat(RX)); });

  window.Salary = { calc: calc, ensurePay: ensurePay, empType: empType, serviceHours: serviceHours, svcMatch: svcMatch, sel: sel };
})();
