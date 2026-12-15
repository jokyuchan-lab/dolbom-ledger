/*
 * 직원 관리: 직원 목록·등록, 사대보험 신청이력/가입현황, 퇴직금 신청이력, 상태변화기록지
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  var LOSS_REASONS = ['11. 개인사정으로 인한 자진 퇴사', '12. 사업장 이전 또는 근로조건(계약조건) 변동 또는 임금체불 등으로 자진퇴사', '22. 폐업·도산(예정포함), 공사중단', '23. 경영상 필요 또는 회사불황으로 인원감축 등에 의한 퇴사(해고·권고사직·계약파기 포함)', '26. 피보험자의 귀책사유에 의한 징계해고, 권고사직 또는 계약 파기', '31. 정년', '32. 계약기간만료, 공사종료', '41. 고용보험 비적용', '42. 이중고용'];
  var REQ_TYPES = ['취득신청', '상실신고', '보수월액', '이직확인서', '휴직신청서', '복직신청서'];
  var REQ_STATUS = ['신청', '진행중', '처리완료', '처리불가'];

  var listF = { status: '재직', name: '', birth: '' };
  function phone(e) { return e.phone || ''; }

  U.page('employee/list', {
    title: '직원관리',
    render: function () {
      var list = st().employees.filter(function (e) {
        if (listF.status && e.status !== listF.status) return false;
        if (listF.name && (e.name || '').indexOf(listF.name) < 0) return false;
        if (listF.birth && String(e.rrn || '').indexOf(listF.birth) !== 0) return false;
        return true;
      });
      var h = U.title('직원관리') + '<div class="srch"><span class="lbl-g">재직상태</span><select id="elSt">' + U.opts(['재직', '휴직', '퇴사'], listF.status, '전체') + '</select>' +
        '<span class="lbl">이름</span><input id="elName" value="' + esc(listF.name) + '"><span class="lbl">생년월일</span><input id="elBirth" value="' + esc(listF.birth) + '" placeholder="예: 650827">' +
        '<button class="btn btn-warning btn-sm" data-act="el-search">검색</button><span class="grow"></span><button class="btn btn-primary btn-sm" data-act="el-new">등록</button></div>' +
        '<div class="bar"><button class="btn btn-danger btn-xs" data-act="el-del">삭제</button><label class="btn btn-default btn-xs">엑셀 등록<input type="file" id="elImport" accept=".xlsx,.csv,.xls" hidden></label><button class="btn btn-default btn-xs" data-act="el-x">엑셀 직원 리스트</button></div>' +
        '<table class="grid"><thead><tr><th><input type="checkbox" class="chk-all" data-group="el-ck"></th><th>No</th><th>이름</th><th>주민번호</th><th>직원유형</th><th>입사일</th><th>연락처</th><th>재직상태</th><th>근무자 구분</th><th>사대보험신청</th></tr></thead><tbody>';
      if (!list.length) h += '<tr><td colspan="10" class="empty">직원이 없습니다. 오른쪽 위 [등록]을 눌러 주세요.</td></tr>';
      list.forEach(function (e, i) {
        h += '<tr><td class="c"><input type="checkbox" class="el-ck" value="' + e.id + '"></td><td class="c">' + (i + 1) + '</td><td class="c"><button class="link" data-act="el-edit" data-id="' + e.id + '">' + esc(e.name) + '</button></td>' +
          '<td class="c">' + esc(C.maskRrn(e.rrn)) + '</td><td class="c">' + esc(e.posi) + '</td><td class="c">' + esc(e.workStart || '') + '</td><td class="c">' + esc(phone(e)) + '</td><td class="c">' + esc(e.status) + '</td><td class="c">' + esc(e.contract) + '</td>' +
          '<td class="nowrap">' + REQ_TYPES.map(function (t, k) { return '<button class="btn btn-xs ' + ['btn-success', 'btn-info', 'btn-default', 'btn-default', 'btn-info', 'btn-info'][k] + '" data-act="req-new" data-t="' + t + '" data-id="' + e.id + '">' + t + '</button>'; }).join('') +
          '<button class="btn btn-xs btn-dark" data-act="sev-new" data-id="' + e.id + '">퇴직금신청</button></td></tr>';
      });
      return h + '</tbody></table><p class="hint">4대보험 신고는 4대사회보험 정보연계센터(EDI)에서 직접 하고, 여기에는 신고한 내용을 기록해 두세요. 버튼을 누르면 신고에 필요한 항목을 적는 창이 열립니다.</p>';
    },
    after: function (root) {
      chkAll(root);
      var f = root.querySelector('#elImport'); f.addEventListener('change', function () { importEmp(f.files[0]); f.value = ''; });
    }
  });
  function chkAll(root) { root.querySelectorAll('.chk-all').forEach(function (c) { c.addEventListener('change', function () { root.querySelectorAll('.' + c.dataset.group).forEach(function (x) { x.checked = c.checked; }); }); }); }
  U.act('el-search', function () { listF.status = document.getElementById('elSt').value; listF.name = document.getElementById('elName').value.trim(); listF.birth = document.getElementById('elBirth').value.trim(); U.render(); });
  U.act('el-new', function () { location.hash = '#employee/edit'; });
  U.act('el-edit', function (el) { location.hash = '#employee/edit?id=' + el.dataset.id; });
  U.act('el-del', function () {
    var ids = Array.prototype.map.call(document.querySelectorAll('.el-ck:checked'), function (c) { return c.value; });
    if (!ids.length) { U.toast('지울 직원을 체크하세요.'); return; }
    if (!confirm(ids.length + '명을 지울까요? 급여 기록은 남지만 목록에서 사라집니다. 퇴사자는 지우지 말고 재직상태를 "퇴사"로 바꾸는 것을 권합니다.')) return;
    st().employees = st().employees.filter(function (e) { return ids.indexOf(e.id) < 0; }); U.commit('삭제했습니다.');
  });
  U.act('el-x', function () {
    var rows = [['이름', '주민번호', '직급', '근로계약', '재직상태', '입사일', '퇴사일', '연락처', '이메일', '주소', '서비스유형', '은행', '계좌번호', '예금주', 'W4C_No', '직원고유번호']];
    st().employees.forEach(function (e) { rows.push([e.name, e.rrn, e.posi, e.contract, e.status, e.workStart, e.workEnd, e.phone, e.email, e.address, e.srv, e.bank, e.account, e.holder, e.w4c, e.empNo]); });
    U.csv('직원리스트.csv', rows);
  });
  async function importEmp(file) {
    if (!file) return;
    var rows; try { rows = await window.XlsxLite.read(file); } catch (e) { alert('파일을 읽지 못했습니다. .xlsx 또는 .csv로 저장해 주세요.'); return; }
    var tb = C.tableToObjects(rows, ['이름|성명']); if (!tb) { alert('"이름" 칸이 있는 표를 찾지 못했습니다. [엑셀 직원 리스트]로 받은 양식에 맞춰 주세요.'); return; }
    var n = 0;
    tb.rows.forEach(function (o) {
      var name = String(C.pick(o, ['이름', '성명']) || '').trim(); if (!name) return;
      st().employees.push({ id: S.uid('e'), name: name, rrn: String(C.pick(o, ['주민번호', '주민등록번호']) || ''), posi: String(C.pick(o, ['직급', '직원유형', '직종']) || ''), contract: String(C.pick(o, ['근로계약', '근무자구분']) || '상용직'), status: String(C.pick(o, ['재직상태']) || '재직'), workStart: C.normDate(C.pick(o, ['입사일', '업무시작일'])), workEnd: C.normDate(C.pick(o, ['퇴사일', '업무종료일'])), phone: String(C.pick(o, ['연락처', '전화']) || ''), email: String(C.pick(o, ['이메일', 'Email']) || ''), address: String(C.pick(o, ['주소']) || ''), srv: String(C.pick(o, ['서비스유형', '서비스']) || ''), bank: String(C.pick(o, ['은행']) || ''), account: String(C.pick(o, ['계좌번호', '계좌']) || ''), holder: String(C.pick(o, ['예금주']) || '') });
      n++;
    });
    U.commit(n + '명을 등록했습니다.');
  }

  // ---------- 직원 등록/수정 ----------
  U.page('employee/edit', {
    title: '직원 등록/수정',
    render: function () {
      var id = U.param('id'), e = st().employees.find(function (x) { return x.id === id; }) || { status: '재직', contract: '상용직' };
      var ph = String(e.phone || '').split('-');
      return '<div class="page-title"><h2>등록/수정 <small>직원</small></h2></div><p class="red small">빨간색 글씨는 필수 항목 입니다.</p><form id="empForm"><table class="form-grid wide">' +
        '<tr><th class="req">이름</th><td><input name="name" required value="' + esc(e.name || '') + '"></td><th class="req">주민번호</th><td><input name="rrn" value="' + esc(e.rrn || '') + '" placeholder="000000-0000000"></td></tr>' +
        '<tr><th class="req">직급</th><td><select name="posi" required>' + U.opts(C.POSITIONS, e.posi, '직급') + '</select></td><th class="req">근로 계약</th><td>' + radio('contract', e.contract, ['상용직', '계약직']) + '</td></tr>' +
        '<tr><th class="req">재직 상태</th><td>' + radio('status', e.status, ['재직', '휴직', '퇴사']) + '</td><th>W4C_No</th><td><input name="w4c" value="' + esc(e.w4c || '') + '"></td></tr>' +
        '<tr><th>연락처</th><td><input name="phone" value="' + esc(e.phone || '') + '" placeholder="010-0000-0000"></td><th>Email</th><td><input name="email" value="' + esc(e.email || '') + '"></td></tr>' +
        '<tr><th>주소</th><td colspan="3"><input name="zip" class="w90" value="' + esc(e.zip || '') + '" placeholder="우편번호"> <input name="address" class="w-half" value="' + esc(e.address || '') + '" placeholder="주소"> <input name="address2" class="w-third" value="' + esc(e.address2 || '') + '" placeholder="상세주소"></td></tr>' +
        '<tr><th>메모</th><td colspan="3"><textarea name="memo" rows="4">' + esc(e.memo || '') + '</textarea></td></tr>' +
        '<tr><th>계좌</th><td colspan="3"><select name="bank">' + U.opts(C.BANKS, e.bank, '은행 선택') + '</select> <span class="lbl">예금주</span><input name="holder" class="w110" value="' + esc(e.holder || '') + '"> <span class="lbl">계좌</span><input name="account" class="w-third" value="' + esc(e.account || '') + '"></td></tr>' +
        '<tr><th class="req">서비스 유형</th><td><select name="srv">' + U.opts(C.SERVICES, e.srv, '서비스 유형') + '</select></td><th>직원고유번호</th><td><input name="empNo" value="' + esc(e.empNo || '') + '"></td></tr>' +
        '<tr><th>급여 구분</th><td colspan="3">' + radio('payType', (e.pay && e.pay.type) || (/요양보호사/.test(e.posi || '') && /방문/.test(e.srv || '') ? '시급' : '월급'), ['시급', '월급']) + ' <small>시급 → [급여 관리], 월급 → [급여 관리(월급)]에 나옵니다</small></td></tr>' +
        '</table><div class="tabs"><span class="on">계약기간</span></div><table class="form-grid wide">' +
        '<tr><th>업무 시작일</th><td><input type="date" name="workStart" value="' + esc(e.workStart || '') + '"></td><th>업무 종료일</th><td><input type="date" name="workEnd" value="' + esc(e.workEnd || '') + '"></td></tr>' +
        '<tr><th>계약 시작일</th><td><input type="date" name="contractStart" value="' + esc(e.contractStart || '') + '"></td><th>계약 종료일</th><td><input type="date" name="contractEnd" value="' + esc(e.contractEnd || '') + '"></td></tr>' +
        '</table><div class="tabs"><span class="on">4대보험 취득·상실</span></div><table class="form-grid wide">' +
        ['pension:국민연금', 'health:건강보험', 'industrial:산재보험', 'employment:고용보험'].map(function (x) {
          var k = x.split(':')[0], l = x.split(':')[1], v = (e.insDates || {})[k] || {};
          return '<tr><th>' + l + '</th><td>취득 <input type="date" name="in_' + k + '" value="' + esc(v.in || '') + '"></td><td colspan="2">상실 <input type="date" name="out_' + k + '" value="' + esc(v.out || '') + '"></td></tr>';
        }).join('') +
        '</table><div class="bar right"><a class="btn btn-default" href="#employee/list">목록</a><button class="btn btn-primary">저장</button></div></form>';
    },
    after: function (root) {
      var form = root.querySelector('#empForm'), id = U.param('id');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var d = U.formData(form), e = st().employees.find(function (x) { return x.id === id; });
        if (!e) { e = { id: S.uid('e') }; st().employees.push(e); }
        var ins = {};
        ['pension', 'health', 'industrial', 'employment'].forEach(function (k) { ins[k] = { in: d['in_' + k], out: d['out_' + k] }; delete d['in_' + k]; delete d['out_' + k]; });
        var payType = d.payType; delete d.payType;
        Object.assign(e, d); e.insDates = ins;
        e.pay = e.pay || {}; e.pay.type = payType;
        if (payType === '월급' && !e.pay.baseWage) e.pay.baseWage = 0;
        S.save(); U.toast('저장했습니다.'); location.hash = '#employee/list';
      });
    }
  });
  function radio(name, val, list) { return list.map(function (x) { return '<label><input type="radio" name="' + name + '" value="' + x + '"' + (val === x ? ' checked' : '') + '>' + x + '</label>'; }).join(' '); }

  // ---------- 사대보험 신청(신고) ----------
  function reqForm(e, type, req) {
    req = req || { type: type, status: '신청', date: U.today(), detail: {} };
    var d = req.detail || {};
    var insCk = ['고용보험', '산재보험', '국민연금', '건강보험'].map(function (k) { return '<label><input type="checkbox" name="ins_' + k + '"' + (d['ins_' + k] !== false ? ' checked' : '') + '>' + k + '</label>'; }).join(' ');
    var body = '';
    if (type === '취득신청') body = '<tr><th>취득일(입사일)</th><td><input type="date" name="date1" value="' + esc(d.date1 || e.workStart || '') + '"></td></tr><tr><th>보수월액(월평균보수)</th><td><input name="amount" class="money" value="' + won(d.amount || 0) + '"></td></tr><tr><th>계약 종료일<br><small>(계약직 필수)</small></th><td><input type="date" name="date2" value="' + esc(d.date2 || e.contractEnd || '') + '"></td></tr><tr><th>건강보험 피부양자</th><td><input name="dependents" value="' + esc(d.dependents || '') + '" placeholder="관계/이름/주민번호"></td></tr>';
    else if (type === '상실신고' || type === '이직확인서') body = '<tr><th>마지막근무(퇴사일)</th><td><input type="date" name="date1" value="' + esc(d.date1 || e.workEnd || '') + '"></td></tr><tr><th>상실사유</th><td><select name="reason">' + U.opts(LOSS_REASONS, d.reason, '선택') + '</select></td></tr><tr><th>구체적사유</th><td><input name="reasonText" value="' + esc(d.reasonText || '') + '"></td></tr><tr><th>퇴사월 잔여급여</th><td><input name="amount" class="money" value="' + won(d.amount || 0) + '"></td></tr><tr><th>퇴직 전 3개월 급여</th><td><input name="m1" class="money w110" value="' + won(d.m1 || 0) + '"> <input name="m2" class="money w110" value="' + won(d.m2 || 0) + '"> <input name="m3" class="money w110" value="' + won(d.m3 || 0) + '"></td></tr><tr><th>1일 소정근로시간</th><td><input name="hours" class="w60" value="' + esc(d.hours || '8') + '"></td></tr>';
    else if (type === '보수월액') body = '<tr><th>현재 보수월액</th><td><input name="amountOld" class="money" value="' + won(d.amountOld || 0) + '"></td></tr><tr><th>변경 보수월액</th><td><input name="amount" class="money" value="' + won(d.amount || 0) + '"></td></tr><tr><th>보수변경사유</th><td><input name="reasonText" value="' + esc(d.reasonText || '') + '"></td></tr><tr><th>변경희망월</th><td><input type="month" name="month" value="' + esc(d.month || '') + '"><br><small>국민연금 보수월액 변경은 신고하는 달 다음 달부터 적용됩니다.</small></td></tr>';
    else body = '<tr><th>' + (type === '휴직신청서' ? '휴직' : '복직') + ' 시작일</th><td><input type="date" name="date1" value="' + esc(d.date1 || '') + '"></td></tr><tr><th>종료일</th><td><input type="date" name="date2" value="' + esc(d.date2 || '') + '"></td></tr><tr><th>사유</th><td><input name="reasonText" value="' + esc(d.reasonText || '') + '"></td></tr>';
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg"><h3>' + type + ' - ' + esc(e.name) + '</h3><table class="form">' +
      '<tr><th>이름 / 주민번호</th><td>' + esc(e.name) + ' / ' + esc(C.maskRrn(e.rrn)) + '</td></tr><tr><th>직책</th><td>' + esc(e.posi) + '</td></tr>' +
      '<tr><th>신청항목</th><td>' + insCk + '</td></tr>' + body +
      '<tr><th>처리상태</th><td><select name="status">' + U.opts(REQ_STATUS, req.status) + '</select> 처리일 <input type="date" name="doneDate" value="' + esc(req.doneDate || '') + '"></td></tr>' +
      '<tr><th>메모</th><td><input name="memo" value="' + esc(req.memo || '') + '"></td></tr></table>' +
      '<div class="dlg-btns"><button class="btn btn-primary" value="ok">신청/저장</button>' + (req.id ? '<button class="btn btn-danger" value="del" formnovalidate>취소신청(삭제)</button>' : '') + '<button class="btn btn-default" value="cancel" formnovalidate>닫기</button></div></form>';
    dlg.onclose = function () {
      if (dlg.returnValue === 'del') { st().insReq = st().insReq.filter(function (x) { return x.id !== req.id; }); U.commit('삭제했습니다.'); return; }
      if (dlg.returnValue !== 'ok') return;
      var f = U.formData(dlg.querySelector('form'));
      req.status = f.status; req.doneDate = f.doneDate; req.memo = f.memo; delete f.status; delete f.doneDate; delete f.memo;
      ['amount', 'amountOld', 'm1', 'm2', 'm3'].forEach(function (k) { if (f[k] !== undefined) f[k] = num(f[k]); });
      req.detail = f; req.empId = e.id;
      if (!req.id) { req.id = S.uid('q'); st().insReq.push(req); }
      // 처리완료된 취득/상실은 직원의 가입현황에 반영
      if (req.status === '처리완료' && (type === '취득신청' || type === '상실신고')) {
        e.insDates = e.insDates || {};
        [['고용보험', 'employment'], ['산재보험', 'industrial'], ['국민연금', 'pension'], ['건강보험', 'health']].forEach(function (p) {
          if (!f['ins_' + p[0]]) return; var x = e.insDates[p[1]] = e.insDates[p[1]] || {};
          if (type === '취득신청') x.in = f.date1; else x.out = f.date1;
        });
        if (type === '상실신고') { e.status = '퇴사'; e.workEnd = e.workEnd || f.date1; }
      }
      U.commit('저장했습니다.');
    };
    dlg.showModal();
  }
  U.act('req-new', function (el) { reqForm(st().employees.find(function (e) { return e.id === el.dataset.id; }), el.dataset.t); });
  U.act('req-edit', function (el) { var r = st().insReq.find(function (x) { return x.id === el.dataset.id; }); reqForm(st().employees.find(function (e) { return e.id === r.empId; }) || { name: '(삭제된 직원)' }, r.type, r); });

  var reqF = { status: '', type: '', y: new Date().getFullYear() };
  U.page('employee/sadeaList', {
    title: '사대보험 신청이력',
    render: function () {
      var list = st().insReq.filter(function (r) { return (!reqF.status || r.status === reqF.status) && (!reqF.type || r.type === reqF.type) && r.date.slice(0, 4) === String(reqF.y); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      var h = U.title('사대보험 신청이력') + '<div class="srch"><select id="rqY">' + U.yearOpts(reqF.y) + '</select><select id="rqS">' + U.opts(REQ_STATUS, reqF.status, '전체') + '</select><select id="rqT">' + U.opts(REQ_TYPES, reqF.type, '전체') + '</select><button class="btn btn-warning btn-sm" data-act="rq-search">검색</button></div>' +
        '<table class="grid"><thead><tr><th>No</th><th>신청일</th><th>이름</th><th>주민번호</th><th>직원유형</th><th>연락처</th><th>재직상태</th><th>보험종류</th><th>신청종류</th><th>처리상태</th><th>처리일</th><th>메모</th></tr></thead><tbody>';
      if (!list.length) h += '<tr><td colspan="12" class="empty">신청이력이 없습니다. [직원 관리]의 취득신청·상실신고 버튼으로 기록하세요.</td></tr>';
      list.forEach(function (r, i) {
        var e = st().employees.find(function (x) { return x.id === r.empId; }) || {};
        var ins = ['고용보험', '산재보험', '국민연금', '건강보험'].filter(function (k) { return r.detail['ins_' + k]; }).map(function (k) { return k.slice(0, 2); }).join('·');
        h += '<tr><td class="c">' + (i + 1) + '</td><td class="c">' + r.date + '</td><td class="c"><button class="link" data-act="req-edit" data-id="' + r.id + '">' + esc(e.name) + '</button></td><td class="c">' + esc(C.maskRrn(e.rrn)) + '</td><td>' + esc(e.posi) + '</td><td>' + esc(e.phone) + '</td><td class="c">' + esc(e.status) + '</td><td class="c">' + ins + '</td><td class="c">' + esc(r.type) + '</td><td class="c"><span class="st-' + esc(r.status) + '">' + esc(r.status) + '</span></td><td class="c">' + esc(r.doneDate || '') + '</td><td>' + esc(r.memo || '') + '</td></tr>';
      });
      return h + '</tbody></table>';
    }
  });
  U.act('rq-search', function () { reqF.y = Number(document.getElementById('rqY').value); reqF.status = document.getElementById('rqS').value; reqF.type = document.getElementById('rqT').value; U.render(); });

  var statF = { status: '재직' };
  U.page('employee/sadeaStat', {
    title: '사대보험 가입현황',
    render: function () {
      var keys = ['pension', 'health', 'industrial', 'employment'];
      var h = U.title('사대보험 가입현황(참고용)') + '<p class="red small">※ 직원 등록 화면에 적은 취득·상실일과, 처리완료된 신청이력을 바탕으로 보여줍니다. 정확한 내용은 각 공단 자료로 확인하세요.</p>' +
        '<div class="srch"><span class="lbl-g">재직상태</span><select id="ssSt">' + U.opts(['재직', '휴직', '퇴사'], statF.status, '전체') + '</select><button class="btn btn-warning btn-sm" data-act="ss-search">검색</button></div>' +
        '<table class="grid"><thead><tr><th rowspan="2">No</th><th rowspan="2">이름</th><th rowspan="2">주민번호</th><th rowspan="2">직원유형</th><th rowspan="2">재직상태</th><th colspan="4">취득일자</th><th colspan="4">상실일자</th></tr><tr><th>국민연금</th><th>건강보험</th><th>산재보험</th><th>고용보험</th><th>국민연금</th><th>건강보험</th><th>산재보험</th><th>고용보험</th></tr></thead><tbody>';
      st().employees.filter(function (e) { return !statF.status || e.status === statF.status; }).forEach(function (e, i) {
        var d = e.insDates || {};
        h += '<tr><td class="c">' + (i + 1) + '</td><td class="c">' + esc(e.name) + '</td><td class="c">' + esc(C.maskRrn(e.rrn)) + '</td><td>' + esc(e.posi) + '</td><td class="c">' + esc(e.status) + '</td>' +
          keys.map(function (k) { return '<td class="c">' + esc((d[k] || {}).in || '') + '</td>'; }).join('') + keys.map(function (k) { return '<td class="c">' + esc((d[k] || {}).out || '') + '</td>'; }).join('') + '</tr>';
      });
      return h + '</tbody></table>';
    }
  });
  U.act('ss-search', function () { statF.status = document.getElementById('ssSt').value; U.render(); });

  // ---------- 퇴직금 ----------
  function sevForm(e, req) {
    req = req || { status: '신청', date: U.today(), detail: { kind: '퇴직', start: e.workStart || '', end: e.workEnd || '' } };
    var d = req.detail;
    // 직전 3개월 급여 자동 채우기
    if (!req.id && d.end && window.Salary) {
      var em = d.end.slice(0, 7), ys = Number(em.slice(0, 4)), ms = Number(em.slice(5, 7));
      ['last', 'm1', 'm2'].forEach(function (k, i) {
        var y = ys, m = ms - i; while (m < 1) { m += 12; y--; }
        var key = y + '-' + C.pad(m);
        if (st().payrolls[key]) d[k] = window.Salary.calc(e, key).gross;
      });
    }
    var res = C.calcSeverance(d.start, d.end, [d.last, d.m1, d.m2], d.days3, d.exclude);
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg"><h3>퇴직금 신청 - ' + esc(e.name) + '</h3><table class="form">' +
      '<tr><th>구분</th><td><select name="kind">' + U.opts(['퇴직', '중간정산'], d.kind) + '</select></td></tr>' +
      '<tr><th>입사(정산시작)일</th><td><input type="date" name="start" value="' + esc(d.start || '') + '"></td></tr>' +
      '<tr><th>퇴사(정산종료)일</th><td><input type="date" name="end" value="' + esc(d.end || '') + '"></td></tr>' +
      '<tr><th>직전 3개월 급여</th><td>마지막달 <input name="last" class="money w90" value="' + won(d.last || 0) + '"> 1개월전 <input name="m1" class="money w90" value="' + won(d.m1 || 0) + '"> 2개월전 <input name="m2" class="money w90" value="' + won(d.m2 || 0) + '"></td></tr>' +
      '<tr><th>3개월 일수</th><td><input name="days3" class="w60" value="' + esc(d.days3 || 92) + '"> 일 <small>(퇴직일 전 3개월 달력 일수)</small></td></tr>' +
      '<tr><th>제외월수</th><td><input name="exclude" class="w60" value="' + esc(d.exclude || 0) + '"> 개월 <small>(월 60시간 미만인 달)</small></td></tr>' +
      '<tr><th>퇴직연금 가입여부</th><td><select name="pensionPlan">' + U.opts(['미가입', 'DB형', 'DC형'], d.pensionPlan) + '</select></td></tr>' +
      '<tr><th>계산 결과</th><td>재직 ' + res.days + '일 · 1일 평균임금 ' + won(res.avgDaily) + '원 · <b>퇴직금 ' + won(res.amount) + '원</b>' + (res.days < 365 ? ' <span class="red">(1년 미만은 지급 대상 아님)</span>' : '') + '<br><small>저장 후 다시 열면 바뀐 값으로 다시 계산합니다. 상여금·연차수당 가산분은 포함하지 않은 참고 금액입니다.</small></td></tr>' +
      '<tr><th>처리상태</th><td><select name="status">' + U.opts(REQ_STATUS, req.status) + '</select> 처리일 <input type="date" name="doneDate" value="' + esc(req.doneDate || '') + '"></td></tr>' +
      '<tr><th>메모</th><td><input name="memo" value="' + esc(req.memo || '') + '"></td></tr></table>' +
      '<div class="dlg-btns"><button class="btn btn-primary" value="ok">신청/저장</button>' + (req.id ? '<button class="btn btn-danger" value="del" formnovalidate>취소신청(삭제)</button>' : '') + '<button class="btn btn-default" value="cancel" formnovalidate>닫기</button></div></form>';
    dlg.onclose = function () {
      if (dlg.returnValue === 'del') { st().sevReq = st().sevReq.filter(function (x) { return x.id !== req.id; }); U.commit('삭제했습니다.'); return; }
      if (dlg.returnValue !== 'ok') return;
      var f = U.formData(dlg.querySelector('form'));
      req.status = f.status; req.doneDate = f.doneDate; req.memo = f.memo;
      ['last', 'm1', 'm2'].forEach(function (k) { f[k] = num(f[k]); });
      delete f.status; delete f.doneDate; delete f.memo;
      req.detail = f; req.empId = e.id;
      req.amount = C.calcSeverance(f.start, f.end, [f.last, f.m1, f.m2], f.days3, f.exclude).amount;
      if (!req.id) { req.id = S.uid('v'); st().sevReq.push(req); }
      U.commit('저장했습니다. 퇴직금 ' + won(req.amount) + '원');
    };
    dlg.showModal();
  }
  U.act('sev-new', function (el) { sevForm(st().employees.find(function (e) { return e.id === el.dataset.id; })); });
  U.act('sev-edit', function (el) { var r = st().sevReq.find(function (x) { return x.id === el.dataset.id; }); sevForm(st().employees.find(function (e) { return e.id === r.empId; }) || { name: '?' }, r); });
  var sevF = { status: '', y: new Date().getFullYear() };
  U.page('employee/toejig', {
    title: '퇴직금 신청이력',
    render: function () {
      var list = st().sevReq.filter(function (r) { return (!sevF.status || r.status === sevF.status) && r.date.slice(0, 4) === String(sevF.y); });
      var h = U.title('퇴직금 신청이력') + '<div class="srch"><select id="svY">' + U.yearOpts(sevF.y) + '</select><select id="svS">' + U.opts(REQ_STATUS, sevF.status, '전체') + '</select><button class="btn btn-warning btn-sm" data-act="sv-search">검색</button></div>' +
        '<table class="grid"><thead><tr><th>No</th><th>신청일</th><th>이름</th><th>주민번호</th><th>직원유형</th><th>연락처</th><th>재직상태</th><th>구분</th><th>정산기간</th><th>퇴직금(참고)</th><th>처리상태</th><th>처리일</th><th>메모</th></tr></thead><tbody>';
      if (!list.length) h += '<tr><td colspan="13" class="empty">퇴직금 신청이력이 없습니다. [직원 관리]의 퇴직금신청 버튼으로 계산·기록하세요.</td></tr>';
      list.forEach(function (r, i) {
        var e = st().employees.find(function (x) { return x.id === r.empId; }) || {};
        h += '<tr><td class="c">' + (i + 1) + '</td><td class="c">' + r.date + '</td><td class="c"><button class="link" data-act="sev-edit" data-id="' + r.id + '">' + esc(e.name) + '</button></td><td class="c">' + esc(C.maskRrn(e.rrn)) + '</td><td>' + esc(e.posi) + '</td><td>' + esc(e.phone) + '</td><td class="c">' + esc(e.status) + '</td><td class="c">' + esc(r.detail.kind) + '</td><td class="c">' + esc(r.detail.start) + ' ~ ' + esc(r.detail.end) + '</td><td class="r b">' + won(r.amount) + '</td><td class="c">' + esc(r.status) + '</td><td class="c">' + esc(r.doneDate || '') + '</td><td>' + esc(r.memo || '') + '</td></tr>';
      });
      return h + '</tbody></table>';
    }
  });
  U.act('sv-search', function () { sevF.y = Number(document.getElementById('svY').value); sevF.status = document.getElementById('svS').value; U.render(); });

  // ---------- 상태변화기록지 ----------
  var rpF = { empId: '', status: '', month: U.thisMonth() };
  U.page('employee/rPaper', {
    title: '상태변화기록지관리',
    render: function () {
      var emps = st().employees.filter(function (e) { return /요양보호사/.test(e.posi || '') && e.status !== '퇴사'; });
      var list = st().rPapers.filter(function (p) { return (!rpF.empId || p.empId === rpF.empId) && (!rpF.status || p.status === rpF.status) && (!rpF.month || p.month === rpF.month); });
      var h = U.title('상태변화기록지관리') + '<div class="rp-wrap"><div class="rp-left"><table class="grid small"><thead><tr><th>번호</th><th>이름</th></tr></thead><tbody>' +
        '<tr class="' + (!rpF.empId ? 'sel' : '') + '"><td class="c">-</td><td class="c"><button class="link" data-act="rp-emp" data-id="">전체</button></td></tr>' +
        emps.map(function (e, i) { return '<tr class="' + (rpF.empId === e.id ? 'sel' : '') + '"><td class="c">' + (i + 1) + '</td><td class="c"><button class="link" data-act="rp-emp" data-id="' + e.id + '">' + esc(e.name) + '</button></td></tr>'; }).join('') +
        '</tbody></table></div><div class="rp-right"><div class="srch"><select id="rpSt">' + U.opts(['작성중', '마감'], rpF.status, '전체') + '</select><input type="month" id="rpM" value="' + rpF.month + '"><button class="btn btn-warning btn-sm" data-act="rp-search">검색</button><span class="grow"></span>' +
        '<button class="btn btn-success btn-sm" data-act="rp-new">기록지 만들기</button><button class="btn btn-info btn-sm" data-act="rp-print">인쇄</button></div>' +
        '<table class="grid small"><thead><tr><th><input type="checkbox" class="chk-all" data-group="rp-ck"></th><th>기록일(년월)</th><th>직원이름</th><th>수급자이름</th><th>등급</th><th>본인부담금</th><th>수급자상태</th><th>1주차</th><th>2주차</th><th>3주차</th><th>4주차</th><th>5주차</th><th>기타</th><th>상태</th></tr></thead><tbody>';
      if (!list.length) h += '<tr><td colspan="14" class="empty">기록지가 없습니다. [기록지 만들기]를 누르면 이 달 서비스 기록이 있는 요양보호사·수급자 짝마다 기록지가 만들어집니다.</td></tr>';
      list.forEach(function (p) {
        var e = st().employees.find(function (x) { return x.id === p.empId; }) || {}, r = st().recipients.find(function (x) { return x.id === p.recipientId; }) || {};
        h += '<tr><td class="c"><input type="checkbox" class="rp-ck" value="' + p.id + '"></td><td class="c">' + p.month + '</td><td class="c">' + esc(e.name) + '</td><td class="c"><button class="link" data-act="rp-open" data-id="' + p.id + '">' + esc(r.name) + '</button></td><td class="c">' + esc(r.grade) + '</td><td class="c">' + esc(r.copayType) + '</td><td class="c">' + esc(r.status) + '</td>' +
          [0, 1, 2, 3, 4].map(function (w) { return '<td class="c">' + ((p.weeks || [])[w] ? '✔' : '') + '</td>'; }).join('') + '<td class="c">' + (p.etc ? '✔' : '') + '</td><td class="c">' + esc(p.status) + '</td></tr>';
      });
      return h + '</tbody></table></div></div>';
    },
    after: function (root) { chkAll(root); }
  });
  U.act('rp-emp', function (el) { rpF.empId = el.dataset.id; U.render(); });
  U.act('rp-search', function () { rpF.status = document.getElementById('rpSt').value; rpF.month = document.getElementById('rpM').value; U.render(); });
  U.act('rp-new', function () {
    var m = rpF.month || U.thisMonth(), pairs = {};
    st().services.forEach(function (s) {
      if ((s.date || '').slice(0, 7) !== m) return;
      var e = st().employees.find(function (x) { return x.name === s.caregiver; }), r = st().recipients.find(function (x) { return x.name === s.recipName; });
      if (e && r) pairs[e.id + '|' + r.id] = 1;
    });
    if (!Object.keys(pairs).length && rpF.empId) {
      var rid = prompt('이 달 서비스 기록이 없습니다. 수급자 이름을 입력하면 빈 기록지를 만듭니다.');
      var r = st().recipients.find(function (x) { return x.name === (rid || '').trim(); }); if (r) pairs[rpF.empId + '|' + r.id] = 1;
    }
    var n = 0;
    Object.keys(pairs).forEach(function (k) {
      var p = k.split('|'); if (st().rPapers.some(function (x) { return x.month === m && x.empId === p[0] && x.recipientId === p[1]; })) return;
      st().rPapers.push({ id: S.uid('p'), month: m, empId: p[0], recipientId: p[1], weeks: ['', '', '', '', ''], etc: '', status: '작성중' }); n++;
    });
    U.commit(n ? n + '장의 기록지를 만들었습니다.' : '새로 만들 기록지가 없습니다. [일정 관리]에 서비스 기록을 올리거나 왼쪽에서 직원을 고른 뒤 다시 눌러 주세요.');
  });
  U.act('rp-open', function (el) {
    var p = st().rPapers.find(function (x) { return x.id === el.dataset.id; });
    var e = st().employees.find(function (x) { return x.id === p.empId; }) || {}, r = st().recipients.find(function (x) { return x.id === p.recipientId; }) || {};
    var ro = p.status === '마감' ? ' disabled' : '';
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg wide"><h3>상태변화기록지 · ' + p.month + '</h3><table class="form"><tr><th>수급자명</th><td>' + esc(r.name) + ' (' + esc(r.grade) + ')</td><th>요양보호사명</th><td>' + esc(e.name) + '</td></tr></table>' +
      '<table class="form">' + [0, 1, 2, 3, 4].map(function (w) { return '<tr><th>' + (w + 1) + '주차</th><td><textarea name="w' + w + '" rows="2"' + ro + '>' + esc((p.weeks || [])[w] || '') + '</textarea></td></tr>'; }).join('') +
      '<tr><th>기타 특이사항</th><td><textarea name="etc" rows="2"' + ro + '>' + esc(p.etc || '') + '</textarea></td></tr></table>' +
      '<div class="dlg-btns">' + (p.status === '마감' ? '<button class="btn btn-warning" value="open">마감취소</button>' : '<button class="btn btn-primary" value="ok">기록지 저장</button><button class="btn btn-warning" value="close">마감하기</button><button class="btn btn-danger" value="del" formnovalidate>기록지 삭제</button>') + '<button class="btn btn-default" value="cancel">닫기</button></div></form>';
    dlg.onclose = function () {
      var v = dlg.returnValue;
      if (v === 'del') { if (confirm('기록지를 지울까요?')) { st().rPapers = st().rPapers.filter(function (x) { return x !== p; }); U.commit(); } return; }
      if (v === 'open') { p.status = '작성중'; U.commit(); return; }
      if (v !== 'ok' && v !== 'close') return;
      var f = U.formData(dlg.querySelector('form'));
      p.weeks = [0, 1, 2, 3, 4].map(function (w) { return f['w' + w]; }); p.etc = f.etc;
      if (v === 'close') p.status = '마감';
      U.commit('저장했습니다.');
    };
    dlg.showModal();
  });
  U.act('rp-print', function () {
    var ids = Array.prototype.map.call(document.querySelectorAll('.rp-ck:checked'), function (c) { return c.value; });
    var list = st().rPapers.filter(function (p) { return ids.indexOf(p.id) >= 0; });
    if (!list.length) { U.toast('인쇄할 기록지를 체크하세요.'); return; }
    var body = list.map(function (p) {
      var e = st().employees.find(function (x) { return x.id === p.empId; }) || {}, r = st().recipients.find(function (x) { return x.id === p.recipientId; }) || {};
      return '<div class="pb"><h1>상태변화기록지</h1><p>' + p.month.replace('-', '년 ') + '월 · ' + esc(st().company.name) + '</p><table><tr><th>수급자명</th><td>' + esc(r.name) + '</td><th>등급</th><td>' + esc(r.grade) + '</td></tr><tr><th>요양보호사명</th><td>' + esc(e.name) + '</td><th>요양보호사 서명</th><td></td></tr></table>' +
        '<table>' + [0, 1, 2, 3, 4].map(function (w) { return '<tr><th style="width:15%">' + (w + 1) + '주차</th><td style="height:70px">' + esc((p.weeks || [])[w] || '') + '</td></tr>'; }).join('') + '<tr><th>기타특이사항</th><td style="height:70px">' + esc(p.etc || '') + '</td></tr></table></div>';
    }).join('');
    U.printWin('상태변화기록지', body);
  });
})();
