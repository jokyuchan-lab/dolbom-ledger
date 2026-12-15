/*
 * 수급자 관리, 일정 관리(공단 자료 업로드), 본인부담금 수납/수정, 요양사 근무현황
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  function rateOf(r) { var t = C.COPAY_TYPES.find(function (x) { return x[0] === r.copayType; }); return t ? t[1] : 15; }

  // =====================================================
  // 수급자 관리
  // =====================================================
  var rF = { status: '수급중', name: '', birth: '' };
  U.page('recipient/list', {
    title: '수급자 리스트',
    render: function () {
      var list = st().recipients.filter(function (r) { return (!rF.status || r.status === rF.status) && (!rF.name || (r.name || '').indexOf(rF.name) >= 0) && (!rF.birth || String(r.rrn || '').indexOf(rF.birth) === 0); });
      var h = U.title('수급자 리스트') + '<div class="srch"><span class="lbl-g">수급자상태</span><select id="rcSt">' + U.opts(['수급중', '계약해지', '사망', '기타'], rF.status, '전체') + '</select><span class="lbl">이름</span><input id="rcName" value="' + esc(rF.name) + '"><span class="lbl">생년월일</span><input id="rcBirth" value="' + esc(rF.birth) + '">' +
        '<button class="btn btn-warning btn-sm" data-act="rc-search">검색</button><span class="grow"></span><a class="btn btn-primary btn-sm" href="#recipient/edit">등록</a></div>' +
        '<div class="bar"><button class="btn btn-danger btn-xs" data-act="rc-del">삭제</button><label class="btn btn-default btn-xs">엑셀 등록<input type="file" id="rcImport" accept=".xlsx,.csv,.xls" hidden></label><button class="btn btn-default btn-xs" data-act="rc-x">엑셀 수급자 리스트</button></div>' +
        '<table class="grid"><thead><tr><th><input type="checkbox" class="chk-all" data-group="rc-ck"></th><th>No</th><th>이름</th><th>생년월일</th><th>인정번호</th><th>등급</th><th>본인부담금</th><th>연락처</th><th>상태</th><th>보호자</th><th>보호자 연락처</th></tr></thead><tbody>';
      if (!list.length) h += '<tr><td colspan="11" class="empty">수급자가 없습니다. [등록]을 누르거나, [일정 관리]에서 공단 청구상세를 올리면 이름이 자동으로 등록됩니다.</td></tr>';
      list.forEach(function (r, i) {
        h += '<tr><td class="c"><input type="checkbox" class="rc-ck" value="' + r.id + '"></td><td class="c">' + (i + 1) + '</td><td class="c"><a href="#recipient/edit?id=' + r.id + '">' + esc(r.name) + '</a></td><td class="c">' + esc(C.maskRrn(r.rrn)) + '</td><td class="c">' + esc(r.ltcNo) + '</td><td class="c">' + esc(r.grade) + '</td><td class="c">' + esc(r.copayType) + '</td><td class="c">' + esc(r.phone) + '</td><td class="c">' + esc(r.status) + '</td><td class="c">' + esc(r.guardian) + '</td><td class="c">' + esc(r.guardianPhone) + '</td></tr>';
      });
      return h + '</tbody></table>';
    },
    after: function (root) {
      root.querySelectorAll('.chk-all').forEach(function (c) { c.addEventListener('change', function () { root.querySelectorAll('.' + c.dataset.group).forEach(function (x) { x.checked = c.checked; }); }); });
      var f = root.querySelector('#rcImport'); f.addEventListener('change', function () { importRecip(f.files[0]); f.value = ''; });
    }
  });
  U.act('rc-search', function () { rF.status = document.getElementById('rcSt').value; rF.name = document.getElementById('rcName').value.trim(); rF.birth = document.getElementById('rcBirth').value.trim(); U.render(); });
  U.act('rc-del', function () {
    var ids = Array.prototype.map.call(document.querySelectorAll('.rc-ck:checked'), function (c) { return c.value; });
    if (!ids.length) { U.toast('지울 수급자를 체크하세요.'); return; }
    if (!confirm(ids.length + '명을 지울까요? 계약이 끝난 분은 상태를 "계약해지"로 바꾸는 것을 권합니다.')) return;
    st().recipients = st().recipients.filter(function (r) { return ids.indexOf(r.id) < 0; }); U.commit();
  });
  U.act('rc-x', function () {
    var rows = [['이름', '주민번호', '인정번호', '장기요양등급', '본인부담금구분', '병명', '연락처', '수급자상태', '주소', '보호자명', '관계', '보호자연락처', '계약시작일', '계약종료일', '인정시작일', '인정종료일']];
    st().recipients.forEach(function (r) { rows.push([r.name, r.rrn, r.ltcNo, r.grade, r.copayType, r.disease, r.phone, r.status, r.address, r.guardian, r.relation, r.guardianPhone, r.contractStart, r.contractEnd, r.ltcStart, r.ltcEnd]); });
    U.csv('수급자리스트.csv', rows);
  });
  async function importRecip(file) {
    if (!file) return;
    var rows; try { rows = await window.XlsxLite.read(file); } catch (e) { alert('파일을 읽지 못했습니다.'); return; }
    var tb = C.tableToObjects(rows, ['이름|성명|수급자']); if (!tb) { alert('"이름" 칸이 있는 표를 찾지 못했습니다.'); return; }
    var n = 0;
    tb.rows.forEach(function (o) {
      var name = String(C.pick(o, ['이름', '수급자성명', '성명', '수급자']) || '').trim(); if (!name) return;
      st().recipients.push({ id: S.uid('r'), name: name, rrn: String(C.pick(o, ['주민번호', '주민등록번호']) || ''), ltcNo: String(C.pick(o, ['인정번호', '인정관리번호']) || ''), grade: String(C.pick(o, ['등급', '장기요양등급']) || ''), copayType: String(C.pick(o, ['본인부담금구분', '본인부담']) || '일반(15%)'), phone: String(C.pick(o, ['연락처']) || ''), status: String(C.pick(o, ['수급자상태', '상태']) || '수급중'), guardian: String(C.pick(o, ['보호자명', '보호자']) || ''), guardianPhone: String(C.pick(o, ['보호자연락처']) || '') });
      n++;
    });
    U.commit(n + '명을 등록했습니다.');
  }
  U.page('recipient/edit', {
    title: '수급자 등록',
    render: function () {
      var r = st().recipients.find(function (x) { return x.id === U.param('id'); }) || { status: '수급중', copayType: '일반(15%)' };
      return '<div class="page-title"><h2>' + (r.id ? '수정' : '등록') + ' <small>수급자</small></h2></div><p class="red small">빨간색 글씨는 필수 항목 입니다.</p><form id="rcForm"><table class="form-grid wide">' +
        '<tr><th class="req">이름</th><td><input name="name" required value="' + esc(r.name || '') + '"></td><th class="req">주민번호</th><td><input name="rrn" value="' + esc(r.rrn || '') + '"></td><th class="req">인정번호</th><td><input name="ltcNo" value="' + esc(r.ltcNo || '') + '" placeholder="예) L1234567890"></td></tr>' +
        '<tr><th class="req">장기요양등급</th><td><select name="grade">' + U.opts(C.GRADES, r.grade, '장기요양등급') + '</select></td><th class="req">본인부담금 구분</th><td><select name="copayType">' + U.opts(C.COPAY_TYPES.map(function (x) { return x[0]; }), r.copayType, '본인부담금') + '</select></td><th>병명</th><td><select name="disease">' + U.opts(['치매', '중풍', '파킨슨', '기타'], r.disease, '병명') + '</select></td></tr>' +
        '<tr><th>연락처</th><td><input name="phone" value="' + esc(r.phone || '') + '"></td><th>Email</th><td><input name="email" value="' + esc(r.email || '') + '"></td><th class="req">수급자 상태</th><td><select name="status">' + U.opts(['수급중', '계약해지', '사망', '기타'], r.status) + '</select></td></tr>' +
        '<tr><th>주소</th><td colspan="5"><input name="address" value="' + esc(r.address || '') + '"></td></tr>' +
        '<tr><th>보호자명</th><td><input name="guardian" value="' + esc(r.guardian || '') + '"></td><th>보호자 주민번호</th><td><input name="guardianRrn" value="' + esc(r.guardianRrn || '') + '"></td><th>관계</th><td><select name="relation">' + U.opts(['본인', '배우자', '자녀', '부모', '형제', '가족', '사회복지공무원', '시군구청장지정', '기타'], r.relation, '관계') + '</select></td></tr>' +
        '<tr><th>보호자 연락처</th><td><input name="guardianPhone" value="' + esc(r.guardianPhone || '') + '"></td><th>보호자 Email</th><td colspan="3"><input name="guardianEmail" value="' + esc(r.guardianEmail || '') + '"></td></tr>' +
        '<tr><th>보호자 주소</th><td colspan="5"><input name="guardianAddress" value="' + esc(r.guardianAddress || '') + '"></td></tr></table>' +
        '<div class="two-col"><div><div class="tabs"><span class="on">계약기간</span></div><table class="form-grid"><tr><th>계약 시작일</th><th>계약 종료일</th></tr><tr><td><input type="date" name="contractStart" value="' + esc(r.contractStart || '') + '"></td><td><input type="date" name="contractEnd" value="' + esc(r.contractEnd || '') + '"></td></tr></table></div>' +
        '<div><div class="tabs"><span class="on">인정번호</span></div><table class="form-grid"><tr><th>인정번호 시작일</th><th>인정번호 종료일</th></tr><tr><td><input type="date" name="ltcStart" value="' + esc(r.ltcStart || '') + '"></td><td><input type="date" name="ltcEnd" value="' + esc(r.ltcEnd || '') + '"></td></tr></table></div></div>' +
        '<div class="bar right"><a class="btn btn-default" href="#recipient/list">목록</a><button class="btn btn-primary">저장</button></div></form>';
    },
    after: function (root) {
      var form = root.querySelector('#rcForm');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var d = U.formData(form), r = st().recipients.find(function (x) { return x.id === U.param('id'); });
        if (!r) { r = { id: S.uid('r') }; st().recipients.push(r); }
        if (r.grade && r.grade !== d.grade) (r.gradeHist = r.gradeHist || []).push({ date: U.today(), from: r.grade, to: d.grade });
        if (r.copayType && r.copayType !== d.copayType) (r.copayHist = r.copayHist || []).push({ date: U.today(), from: r.copayType, to: d.copayType });
        Object.assign(r, d); S.save(); U.toast('저장했습니다.'); location.hash = '#recipient/list';
      });
    }
  });

  // =====================================================
  // 일정관리: 공단 파일 업로드 + 수급자 × 월 현황
  // =====================================================
  var sF = { y: new Date().getFullYear(), status: '수급중', name: '' };
  U.page('schedule/list', {
    title: '일정관리',
    render: function () {
      var h = '<div class="page-title"><h2>일정관리</h2></div><div class="bar"><label class="btn btn-success btn-sm">① 일정계획 업로드<input type="file" class="up" data-k="plans" accept=".xlsx,.xls,.csv" hidden></label>' +
        '<label class="btn btn-warning btn-sm">② 청구내역 업로드<input type="file" class="up" data-k="claims" accept=".xlsx,.xls,.csv" hidden></label>' +
        '<label class="btn btn-info btn-sm">③ 청구상세 업로드<input type="file" class="up" data-k="services" accept=".xlsx,.xls,.csv" hidden></label></div>' +
        '<p class="small">①: 일정계획 업로드 / ②: 청구내역 업로드 / ③: 청구상세 업로드 — 국민건강보험공단 장기요양정보시스템에서 내려받은 엑셀 파일을 올리세요.<br><span class="red">해당월 자료 있음(일정계획·청구내역·청구상세) : 볼록한 버튼</span> · 청구상세가 있어야 본인부담금·급여(시급) 계산이 됩니다.</p>' +
        '<div class="srch"><select id="scY">' + U.yearOpts(sF.y) + '</select><select id="scSt">' + U.opts(['수급중', '계약해지', '사망', '기타'], sF.status, '전체') + '</select><input id="scName" placeholder="수급자명" value="' + esc(sF.name) + '"><button class="btn btn-default btn-sm" data-act="sc-search">검색</button><span class="grow"></span><button class="btn btn-danger btn-xs" data-act="sc-clear">업로드 자료 지우기</button></div>' +
        '<table class="grid"><thead><tr><th>이름</th><th>생년월일</th><th>등급</th><th>본인부담율</th>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<th>' + m + '월</th>'; }).join('') + '<th>본인부담금<br>집계표</th></tr></thead><tbody>';
      var recs = st().recipients.filter(function (r) { return (!sF.status || r.status === sF.status) && (!sF.name || (r.name || '').indexOf(sF.name) >= 0); });
      if (!recs.length) h += '<tr><td colspan="17" class="empty">수급자가 없습니다.</td></tr>';
      recs.forEach(function (r) {
        h += '<tr><td class="c"><a href="#recipient/edit?id=' + r.id + '">' + esc(r.name) + '</a></td><td class="c">' + esc(String(r.rrn || '').slice(0, 6)) + '</td><td class="c">' + esc(r.grade) + '</td><td class="c">' + esc(r.copayType) + '</td>' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) {
            var key = sF.y + '-' + C.pad(m);
            var has = st().services.some(function (s) { return s.recipName === r.name && (s.date || '').slice(0, 7) === key; });
            return '<td class="c"><button class="btn btn-xs ' + (has ? 'btn-raised' : 'btn-flat') + '" data-act="sc-month" data-id="' + r.id + '" data-k="' + key + '">' + m + '월</button></td>';
          }).join('') + '<td class="c"><button class="btn btn-xs" data-act="sc-sum" data-id="' + r.id + '">출력</button></td></tr>';
      });
      return h + '</tbody></table><p class="hint">업로드된 자료: 일정계획 ' + st().plans.length + '건 · 청구내역 ' + st().claims.length + '건 · 청구상세 ' + st().services.length + '건</p>';
    },
    after: function (root) {
      root.querySelectorAll('.up').forEach(function (inp) { inp.addEventListener('change', function () { upload(inp.dataset.k, inp.files[0]); inp.value = ''; }); });
    }
  });
  U.act('sc-search', function () { sF.y = Number(document.getElementById('scY').value); sF.status = document.getElementById('scSt').value; sF.name = document.getElementById('scName').value.trim(); U.render(); });
  U.act('sc-clear', function () {
    var m = prompt('지울 달을 입력하세요 (예: ' + U.thisMonth() + '). 그 달의 일정계획·청구내역·청구상세 업로드 자료를 지웁니다.');
    if (!m || !/^\d{4}-\d{2}$/.test(m)) return;
    ['plans', 'claims', 'services'].forEach(function (k) { st()[k] = st()[k].filter(function (s) { return (s.date || s.month || '').slice(0, 7) !== m; }); });
    U.commit(m + ' 업로드 자료를 지웠습니다.');
  });
  async function upload(kind, file) {
    if (!file) return;
    var rows; try { rows = await window.XlsxLite.read(file); } catch (e) { alert(e.message === 'OLD_XLS' ? '옛날 엑셀(.xls) 형식입니다. 엑셀에서 [다른 이름으로 저장 → .xlsx] 후 올려 주세요.' : '파일을 읽지 못했습니다.'); return; }
    var tb = C.tableToObjects(rows, kind === 'claims' ? ['수급자|성명'] : ['수급자|성명', '일자|제공일|급여제공일']);
    if (!tb) { alert('수급자·일자 칸이 있는 표를 찾지 못했습니다. 공단에서 받은 파일인지 확인해 주세요.'); return; }
    var added = 0, months = {}, newRecips = 0;
    var list = tb.rows.map(function (o) {
      var x = {
        recipName: String(C.pick(o, ['수급자성명', '수급자명', '수급자', '성명']) || '').trim(),
        ltcNo: String(C.pick(o, ['인정관리번호', '인정번호', '장기요양인정번호']) || '').trim(),
        caregiver: String(C.pick(o, ['요양보호사명', '요양보호사', '제공자', '직원명', '급여제공자']) || '').trim(),
        date: C.normDate(C.pick(o, ['일자', '급여제공일', '제공일', '서비스일자', '청구월', '급여제공기간'])),
        start: C.normTime(C.pick(o, ['시작시간', '시작'])), end: C.normTime(C.pick(o, ['종료시간', '종료'])),
        service: String(C.pick(o, ['서비스', '급여종류', '서비스종류']) || '').trim(),
        code: String(C.pick(o, ['수가코드', '서비스수가코드']) || ''), feeName: String(C.pick(o, ['수가명']) || ''),
        fee: num(C.pick(o, ['수가', '급여비용', '청구금액', '총액'])), copayRate: num(C.pick(o, ['본인부담금(%)', '본인부담률', '본인부담율'])),
        copay: num(C.pick(o, ['본인부담금', '본인일부부담금'])),
        minutes: num(C.pick(o, ['봉사시간(분)', '제공시간(분)', '급여제공시간', '제공시간'])),
        night: num(C.pick(o, ['야간봉사시간(분)', '야간'])), deep: num(C.pick(o, ['심야봉사시간(분)', '심야'])),
        weekend: num(C.pick(o, ['주말봉사시간(분)', '주말'])), holiday: num(C.pick(o, ['공휴일봉사시간(분)', '공휴일']))
      };
      if (!x.minutes && x.start && x.end) { var a = x.start.split(':'), b = x.end.split(':'); x.minutes = (Number(b[0]) * 60 + Number(b[1])) - (Number(a[0]) * 60 + Number(a[1])); if (x.minutes < 0) x.minutes += 1440; }
      if (kind === 'claims' && !x.date) { var cm = String(C.pick(o, ['청구월', '급여제공년월', '제공년월']) || ''); var mm = cm.match(/(\d{4})\D?(\d{2})/); if (mm) x.date = mm[1] + '-' + mm[2] + '-01'; }
      return x;
    }).filter(function (x) { return x.recipName && x.date; });
    if (!list.length) { alert('읽을 수 있는 줄이 없습니다.'); return; }
    list.forEach(function (x) { months[x.date.slice(0, 7)] = 1; });
    var ms = Object.keys(months);
    if (st()[kind].some(function (s) { return ms.indexOf((s.date || '').slice(0, 7)) >= 0; }) && !confirm(ms.join(', ') + ' 자료가 이미 있습니다. 지우고 새로 올릴까요?')) return;
    st()[kind] = st()[kind].filter(function (s) { return ms.indexOf((s.date || '').slice(0, 7)) < 0; }).concat(list);
    added = list.length;
    // 수급자 자동 등록
    list.forEach(function (x) {
      if (st().recipients.some(function (r) { return r.name === x.recipName; })) return;
      st().recipients.push({ id: S.uid('r'), name: x.recipName, ltcNo: x.ltcNo, status: '수급중', copayType: x.copayRate ? (C.COPAY_TYPES.find(function (t) { return t[1] === x.copayRate; }) || ['일반(15%)'])[0] : '일반(15%)' });
      newRecips++;
    });
    U.commit(added + '건을 올렸습니다 (' + ms.join(', ') + ').' + (newRecips ? ' 새 수급자 ' + newRecips + '명을 등록했습니다.' : ''));
  }
  function monthServices(r, key) { return st().services.filter(function (s) { return s.recipName === r.name && (s.date || '').slice(0, 7) === key; }).sort(function (a, b) { return (a.date + a.start) < (b.date + b.start) ? -1 : 1; }); }
  U.act('sc-month', function (el) {
    var r = st().recipients.find(function (x) { return x.id === el.dataset.id; }), list = monthServices(r, el.dataset.k);
    var tot = 0, cp = 0; list.forEach(function (s) { tot += num(s.fee); cp += s.copay || C.calcCopay(s.fee, s.copayRate || rateOf(r)); });
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg wide"><h3>' + esc(r.name) + ' · ' + el.dataset.k + ' 일정 (' + list.length + '건)</h3><div class="scroll-y"><table class="grid small"><thead><tr><th>일자</th><th>요양보호사</th><th>시작</th><th>종료</th><th>서비스</th><th>수가코드</th><th>수가</th><th>본인부담(%)</th><th>시간(분)</th></tr></thead><tbody>' +
      list.map(function (s) { return '<tr><td>' + s.date + '</td><td>' + esc(s.caregiver) + '</td><td>' + esc(s.start) + '</td><td>' + esc(s.end) + '</td><td>' + esc(s.service) + '</td><td>' + esc(s.code) + '</td><td class="r">' + won(s.fee) + '</td><td class="r">' + (s.copayRate || rateOf(r)) + '</td><td class="r">' + num(s.minutes) + '</td></tr>'; }).join('') +
      '<tr class="total"><td colspan="6">합계 (본인부담금 ' + won(cp) + '원)</td><td class="r">' + won(tot) + '</td><td></td><td></td></tr></tbody></table></div><div class="dlg-btns"><button class="btn btn-default">닫기</button></div></form>';
    dlg.onclose = null; dlg.showModal();
  });
  U.act('sc-sum', function (el) {
    var r = st().recipients.find(function (x) { return x.id === el.dataset.id; });
    var body = '<h1>본인부담금 집계표</h1><p>' + sF.y + '년 · ' + esc(r.name) + ' (' + esc(r.grade || '') + ', ' + esc(r.copayType || '') + ') · ' + esc(st().company.name) + '</p><table><thead><tr><th>월</th><th>제공횟수</th><th>급여비용 총액</th><th>본인부담금</th><th>공단부담금</th><th>수납액</th><th>미납</th></tr></thead><tbody>';
    var T = [0, 0, 0, 0, 0, 0];
    for (var m = 1; m <= 12; m++) {
      var key = sF.y + '-' + C.pad(m), b = bill(r, key), p = ((st().copay[key] || {})[r.id]) || {};
      var paid = num(p.paid);
      body += '<tr><td class="c">' + m + '월</td><td class="r">' + b.count + '</td><td class="r">' + won(b.total) + '</td><td class="r">' + won(b.copay) + '</td><td class="r">' + won(b.total - b.copay) + '</td><td class="r">' + won(paid) + '</td><td class="r">' + won(b.copay + b.extra - paid) + '</td></tr>';
      T[0] += b.count; T[1] += b.total; T[2] += b.copay; T[3] += b.total - b.copay; T[4] += paid; T[5] += b.copay + b.extra - paid;
    }
    body += '<tr class="b"><td class="c">합계</td>' + T.map(function (v, i) { return '<td class="r">' + (i ? won(v) : v) + '</td>'; }).join('') + '</tr></tbody></table>';
    U.printWin('본인부담금 집계표', body);
  });

  // =====================================================
  // 본인부담금 수납 / 수정
  // =====================================================
  var pF = { y: new Date().getFullYear(), m: new Date().getMonth() + 1, name: '' };
  function pk() { return pF.y + '-' + C.pad(pF.m); }
  function bill(r, key) {
    var list = monthServices(r, key), total = 0, copay = 0;
    list.forEach(function (s) { total += num(s.fee); copay += s.copay ? num(s.copay) : C.calcCopay(s.fee, s.copayRate || rateOf(r)); });
    var p = ((st().copay[key] || {})[r.id]) || {};
    if (p.totalOverride !== undefined && p.totalOverride !== '') total = num(p.totalOverride);
    if (p.copayOverride !== undefined && p.copayOverride !== '') copay = num(p.copayOverride);
    var extra = num(p.meal) + num(p.room) + num(p.beauty);
    return { count: list.length, total: total, copay: C.floor10(copay), extra: extra };
  }
  function prevUnpaid(r, key) {
    var sum = 0;
    Object.keys(st().copay).forEach(function (k) {
      if (k >= key) return;
      var p = st().copay[k][r.id]; if (!p) return;
      var b = bill(r, k); sum += b.copay + b.extra - num(p.paid);
    });
    return sum;
  }
  function feePage(edit) {
    var key = pk(), recs = st().recipients.filter(function (r) { return (!pF.name || r.name.indexOf(pF.name) >= 0) && (r.status === '수급중' || ((st().copay[key] || {})[r.id]) || monthServices(r, key).length); });
    var h = U.title(edit ? '본인부담금 수정' : '본인부담금 수납') + '<div class="srch"><select id="pfY">' + U.yearOpts(pF.y) + '</select><select id="pfM">' + U.monthOpts(pF.m) + '</select><input id="pfN" placeholder="수급자명" value="' + esc(pF.name) + '"><button class="btn btn-warning btn-sm" data-act="pf-search">검색</button><span class="grow"></span>' +
      '<button class="btn btn-success btn-sm" data-act="pf-x-year">본인부담금청구(년) 엑셀</button><button class="btn btn-success btn-sm" data-act="pf-x-ledger-year">수납대장(년) 엑셀</button><button class="btn btn-success btn-sm" data-act="pf-x-ledger">수납대장 엑셀</button><button class="btn btn-warning btn-sm" data-act="pf-print">청구서 인쇄</button></div>' +
      (edit ? '<p class="hint">공단 자료와 다르게 청구해야 할 때 수가 총액이나 본인부담금을 직접 고칩니다. 비워 두면 청구상세 자료로 계산한 값이 쓰입니다.</p>' :
        '<div class="bar"><button class="btn btn-danger btn-xs" data-act="pf-del">삭제</button><button class="btn btn-primary btn-xs" data-act="pf-save">저장</button><button class="btn btn-default btn-xs" data-act="pf-cancel">수납취소</button>' +
        '<span class="lbl">일괄설정</span><input type="date" id="pfBDate" value="' + U.today() + '"><select id="pfBType">' + U.opts(['카드', '현금', '계좌이체', '급여공제'], '', '수납방법') + '</select><button class="btn btn-default btn-xs" data-act="pf-batch">적용(체크한 분 완납 처리)</button></div>') +
      '<table class="grid small"><thead><tr><th rowspan="2"><input type="checkbox" class="chk-all" data-group="pf-ck"></th><th rowspan="2">이름</th><th rowspan="2">생년월일</th><th>등급</th><th>수가 총액</th><th colspan="2">수납일</th><th rowspan="2">수납방법</th><th>전월미납</th><th>식비</th><th rowspan="2">이미용비</th><th rowspan="2">메모</th><th rowspan="2">수납<br>상태</th></tr>' +
      '<tr><th>본인<br>부담율</th><th>본인<br>부담금</th><th>수납금</th><th>합계</th><th>미납</th><th>상급침실료</th></tr></thead><tbody>';
    if (!recs.length) h += '<tr><td colspan="13" class="empty">이 달 자료가 없습니다. [일정관리]에서 청구상세를 먼저 올려 주세요.</td></tr>';
    recs.forEach(function (r) {
      var b = bill(r, key), p = ((st().copay[key] || {})[r.id]) || {}, prev = prevUnpaid(r, key), due = b.copay + b.extra + prev, paid = num(p.paid);
      var status = !due ? '-' : paid >= due ? '완납' : paid ? '부분' : '미납';
      h += '<tr data-id="' + r.id + '"><td rowspan="2" class="c"><input type="checkbox" class="pf-ck" value="' + r.id + '"></td><td rowspan="2" class="c">' + esc(r.name) + '</td><td rowspan="2" class="c">' + esc(String(r.rrn || '').slice(0, 6)) + '</td>' +
        '<td class="c">' + esc(r.grade) + '</td><td class="r">' + (edit ? '<input class="money w90 pf-in" data-k="totalOverride" value="' + (p.totalOverride !== undefined && p.totalOverride !== '' ? won(p.totalOverride) : '') + '" placeholder="' + won(b.total) + '">' : won(b.total)) + '</td>' +
        '<td colspan="2"><input type="date" class="pf-in" data-k="date" value="' + esc(p.date || '') + '"></td><td rowspan="2"><select class="pf-in" data-k="method">' + U.opts(['카드', '현금', '계좌이체', '급여공제'], p.method, '수납방법') + '</select></td>' +
        '<td class="r">' + won(prev) + '</td><td><input class="money w70 pf-in" data-k="meal" value="' + won(p.meal || 0) + '"></td><td rowspan="2"><input class="money w70 pf-in" data-k="beauty" value="' + won(p.beauty || 0) + '"></td>' +
        '<td rowspan="2"><input class="pf-in" data-k="memo" value="' + esc(p.memo || '') + '" placeholder="메모"></td><td rowspan="2" class="c st-' + status + '">' + status + '</td></tr>' +
        '<tr data-id="' + r.id + '"><td class="c">' + esc(r.copayType || '') + '</td><td class="r b">' + (edit ? '<input class="money w90 pf-in" data-k="copayOverride" value="' + (p.copayOverride !== undefined && p.copayOverride !== '' ? won(p.copayOverride) : '') + '" placeholder="' + won(b.copay) + '">' : won(b.copay)) + '</td>' +
        '<td><input class="money w90 pf-in" data-k="paid" value="' + won(paid) + '"></td><td class="r b">' + won(due) + '</td><td class="r ' + (due - paid > 0 ? 'out' : '') + '">' + won(due - paid) + '</td><td><input class="money w70 pf-in" data-k="room" value="' + won(p.room || 0) + '"></td></tr>';
    });
    return h + '</tbody></table>';
  }
  function feeAfter(root) {
    root.querySelectorAll('.chk-all').forEach(function (c) { c.addEventListener('change', function () { root.querySelectorAll('.' + c.dataset.group).forEach(function (x) { x.checked = c.checked; }); }); });
    root.querySelectorAll('.pf-in').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var id = inp.closest('tr').dataset.id, key = pk(), m = st().copay[key] = st().copay[key] || {}, p = m[id] = m[id] || {};
        var k = inp.dataset.k;
        p[k] = (k === 'date' || k === 'method' || k === 'memo') ? inp.value : (inp.value === '' && /Override/.test(k) ? '' : num(inp.value));
        U.commit();
      });
    });
  }
  U.page('schedule/payFee', { title: '본인부담금 수납', render: function () { return feePage(false); }, after: feeAfter });
  U.page('schedule/editFee', { title: '본인부담금 수정', render: function () { return feePage(true); }, after: feeAfter });
  U.act('pf-search', function () { pF.y = Number(document.getElementById('pfY').value); pF.m = Number(document.getElementById('pfM').value); pF.name = document.getElementById('pfN').value.trim(); U.render(); });
  function pfChecked() { return Array.prototype.map.call(document.querySelectorAll('.pf-ck:checked'), function (c) { return c.value; }); }
  U.act('pf-save', function () { S.save(); U.toast('저장했습니다.'); });
  U.act('pf-del', function () { var ids = pfChecked(); if (!ids.length) return U.toast('체크하세요.'); if (!confirm('체크한 분의 이 달 수납 기록을 지울까요?')) return; ids.forEach(function (id) { delete (st().copay[pk()] || {})[id]; }); U.commit(); });
  U.act('pf-cancel', function () { var ids = pfChecked(); if (!ids.length) return U.toast('체크하세요.'); ids.forEach(function (id) { var p = (st().copay[pk()] || {})[id]; if (p) { p.paid = 0; p.date = ''; } }); U.commit('수납을 취소했습니다.'); });
  U.act('pf-batch', function () {
    var ids = pfChecked(); if (!ids.length) return U.toast('체크하세요.');
    var d = document.getElementById('pfBDate').value, t = document.getElementById('pfBType').value, key = pk();
    ids.forEach(function (id) {
      var r = st().recipients.find(function (x) { return x.id === id; }), m = st().copay[key] = st().copay[key] || {}, p = m[id] = m[id] || {};
      var b = bill(r, key); p.date = d; p.method = t || p.method; p.paid = b.copay + b.extra + prevUnpaid(r, key);
    });
    U.commit(ids.length + '명을 완납 처리했습니다.');
  });
  U.act('pf-print', function () {
    var ids = pfChecked(), key = pk(), c = st().company;
    var recs = st().recipients.filter(function (r) { return ids.length ? ids.indexOf(r.id) >= 0 : bill(r, key).count; });
    if (!recs.length) return U.toast('출력할 수급자가 없습니다.');
    var body = recs.map(function (r) {
      var b = bill(r, key), p = ((st().copay[key] || {})[r.id]) || {}, prev = prevUnpaid(r, key);
      return '<div class="pb"><h1>장기요양급여비용 명세서 (청구서)</h1><p>' + pF.y + '년 ' + pF.m + '월분</p><table><tr><th>기관명</th><td>' + esc(c.name) + '</td><th>장기요양기관기호</th><td>' + esc(c.ltcNo) + '</td></tr><tr><th>수급자</th><td>' + esc(r.name) + '</td><th>인정번호</th><td>' + esc(r.ltcNo) + '</td></tr><tr><th>등급</th><td>' + esc(r.grade) + '</td><th>본인부담 구분</th><td>' + esc(r.copayType) + '</td></tr></table>' +
        '<table><tr><th>급여비용 총액</th><td class="r">' + won(b.total) + '</td></tr><tr><th>공단부담금</th><td class="r">' + won(b.total - b.copay) + '</td></tr><tr><th>본인부담금</th><td class="r">' + won(b.copay) + '</td></tr><tr><th>비급여 (식비 ' + won(p.meal || 0) + ' / 상급침실 ' + won(p.room || 0) + ' / 이미용 ' + won(p.beauty || 0) + ')</th><td class="r">' + won(b.extra) + '</td></tr><tr><th>전월 미납액</th><td class="r">' + won(prev) + '</td></tr><tr class="b"><th>납부하실 금액</th><td class="r">' + won(b.copay + b.extra + prev) + ' 원</td></tr></table>' +
        '<p>입금 계좌: ' + esc((c.bank || '') + ' ' + (c.account || '') + ' (예금주 ' + (c.holder || c.name) + ')') + '</p><p style="text-align:right;margin-top:30px">' + U.today() + '<br>' + esc(c.name) + ' (인)</p></div>';
    }).join('');
    U.printWin('본인부담금 청구서', body);
  });
  U.act('pf-x-ledger', function () {
    var key = pk(), rows = [['수급자', '등급', '본인부담율', '수가총액', '본인부담금', '식비', '상급침실료', '이미용비', '전월미납', '합계', '수납일', '수납방법', '수납금', '미납', '메모']];
    st().recipients.forEach(function (r) { var b = bill(r, key), p = ((st().copay[key] || {})[r.id]) || {}, prev = prevUnpaid(r, key); if (!b.count && !p.paid) return; rows.push([r.name, r.grade, r.copayType, b.total, b.copay, p.meal || 0, p.room || 0, p.beauty || 0, prev, b.copay + b.extra + prev, p.date || '', p.method || '', p.paid || 0, b.copay + b.extra + prev - num(p.paid), p.memo || '']); });
    U.csv('수납대장_' + key + '.csv', rows);
  });
  U.act('pf-x-ledger-year', function () {
    var rows = [['월', '수급자', '본인부담금', '비급여', '수납일', '수납방법', '수납금']];
    for (var m = 1; m <= 12; m++) { var key = pF.y + '-' + C.pad(m); st().recipients.forEach(function (r) { var b = bill(r, key), p = ((st().copay[key] || {})[r.id]) || {}; if (!b.count && !p.paid) return; rows.push([key, r.name, b.copay, b.extra, p.date || '', p.method || '', p.paid || 0]); }); }
    U.csv('수납대장_' + pF.y + '.csv', rows);
  });
  U.act('pf-x-year', function () {
    var rows = [['수급자'].concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return m + '월'; })).concat(['합계'])];
    st().recipients.forEach(function (r) { var line = [r.name], t = 0; for (var m = 1; m <= 12; m++) { var b = bill(r, pF.y + '-' + C.pad(m)); line.push(b.copay); t += b.copay; } line.push(t); if (t) rows.push(line); });
    U.csv('본인부담금청구_' + pF.y + '.csv', rows);
  });

  // =====================================================
  // 요양사 근무현황
  // =====================================================
  var eY = new Date().getFullYear();
  U.page('schedule/emplist', {
    title: '요양사 근무현황',
    render: function () {
      var h = U.title('요양사 근무현황') + '<div class="srch"><select id="ewY">' + U.yearOpts(eY) + '</select><button class="btn btn-warning btn-sm" data-act="ew-go">검색</button><span class="grow"></span><button class="btn btn-info btn-sm" data-act="ew-x">근무시간(年) 엑셀</button></div>' +
        '<table class="grid"><thead><tr><th>이름</th><th>생년월일</th><th>직원유형</th>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<th>' + m + '월</th>'; }).join('') + '</tr></thead><tbody>';
      var emps = st().employees.filter(function (e) { return /요양보호사|간호/.test(e.posi || ''); });
      if (!emps.length) h += '<tr><td colspan="15" class="empty">요양보호사가 없습니다.</td></tr>';
      emps.forEach(function (e) {
        h += '<tr><td class="c">' + esc(e.name) + '</td><td class="c">' + esc(String(e.rrn || '').slice(0, 6)) + '</td><td>' + esc(e.posi) + '</td>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) {
          var w = window.Salary.serviceHours(e, eY + '-' + C.pad(m));
          return '<td class="c">' + (w.total ? '<span class="' + (w.total < 60 ? 'out' : '') + '" title="60시간 미만이면 빨간색">' + w.total + 'h</span>' : '') + '</td>';
        }).join('') + '</tr>';
      });
      return h + '</tbody></table><p class="hint">청구상세 업로드 자료의 제공시간 합계입니다. 월 60시간 미만은 빨간색(퇴직금·4대보험 판단에 참고).</p>';
    }
  });
  U.act('ew-go', function () { eY = Number(document.getElementById('ewY').value); U.render(); });
  U.act('ew-x', function () {
    var rows = [['이름', '직원유형'].concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return m + '월(시간)'; }))];
    st().employees.filter(function (e) { return /요양보호사|간호/.test(e.posi || ''); }).forEach(function (e) { rows.push([e.name, e.posi].concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return window.Salary.serviceHours(e, eY + '-' + C.pad(m)).total; }))); });
    U.csv('근무시간_' + eY + '.csv', rows);
  });
})();
