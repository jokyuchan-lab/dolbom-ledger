/*
 * 첫 화면, 업체 정보, 백업·복원, 커뮤니티(근로계약서·메모장)
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  // =====================================================
  // 첫 화면
  // =====================================================
  U.page('home', {
    title: '메인',
    render: function () {
      var s = st(), m = U.thisMonth(), y = new Date().getFullYear();
      var und = s.bookTx.filter(function (t) { return !t.semok; }).length;
      var notApplied = s.bankTx.filter(function (t) { return !t.applied; }).length;
      var openMonths = []; for (var i = 1; i < new Date().getMonth() + 1; i++) { var k = y + '-' + C.pad(i); if (!(s.closes[k] || {}).centerAt && s.bookTx.some(function (t) { return t.date.slice(0, 7) === k; })) openMonths.push(i + '월'); }
      var bal = s.bankbooks.reduce(function (a, b) { return a + num(b.openingBalance); }, 0) + s.bookTx.reduce(function (a, t) { return a + C.cashDelta(t); }, 0);
      var empN = s.employees.filter(function (e) { return e.status === '재직'; }).length, recN = s.recipients.filter(function (r) { return r.status === '수급중'; }).length;
      var mw = num(s.company.minWage) || 10700;
      var empty = !s.bankbooks.length && !s.employees.length;
      var h = '<div class="hero"><div class="hero-in"><h1>' + esc(s.company.programName || '우리센터 회계관리') + '</h1><p>' + esc(s.company.name) + ' 노인장기요양기관 업무관리 프로그램</p></div></div>';
      if (empty) h += '<div class="panel notice"><div class="panel-h">처음 시작하기</div><p><b>실버원을 쓰고 계셨다면:</b> <a class="btn btn-primary btn-sm" href="#company/import">실버원 자료 가져오기</a> 로 장부·직원·수급자를 한 번에 옮길 수 있습니다.</p><ol><li><a href="#company/info">업체 정보</a>에서 기관 정보를 확인하세요.</li><li><a href="#acnt/bankbook">회계 > 계좌 관리</a>에서 운영비 통장을 등록하세요 (시작 잔액 포함).</li><li><a href="#employee/list">직원 관리</a>, <a href="#recipient/list">수급자 관리</a>에 등록하세요. (엑셀로 한 번에 올릴 수 있어요)</li><li>매달: 은행 거래내역 엑셀 → <a href="#acnt/transInfo">회계 > 전체 내역</a>에 올리고 세목 지정 → <a href="#acnt/close">마감</a> → <a href="#acnt/output">장부 출력</a></li></ol>' +
        '<p>먼저 둘러보시려면 <button class="btn btn-primary btn-sm" data-act="sample">예시 자료 넣어보기</button> (나중에 [업체 정보 > 백업·복원]에서 모두 지울 수 있어요)</p></div>';
      h += '<div class="home-grid"><div class="panel"><div class="panel-h">이번 달 할 일 (' + m + ')</div><ul class="todo">' +
        '<li><a href="#acnt/transInfo">장부에 아직 적용하지 않은 은행 거래</a> <b class="' + (notApplied ? 'out' : '') + '">' + notApplied + '건</b></li>' +
        '<li><a href="#acnt/book">세목이 정해지지 않은 장부 거래</a> <b class="' + (und ? 'out' : '') + '">' + und + '건</b></li>' +
        '<li><a href="#acnt/close">마감하지 않은 지난 달</a> <b>' + (openMonths.join(', ') || '없음') + '</b></li>' +
        '<li><a href="#salary/hourly">' + m + ' 급여</a> <b>' + ((s.payrolls[m] || {}).closed ? '마감' : '작성 전/작성중') + '</b></li></ul></div>' +
        '<div class="panel"><div class="panel-h">현황</div><table class="mini wide"><tr><th>계좌 잔액 합계</th><td class="r b">' + won(bal) + ' 원</td></tr><tr><th>재직 직원</th><td class="r">' + empN + ' 명</td></tr><tr><th>수급중 수급자</th><td class="r">' + recN + ' 명</td></tr></table></div>' +
        '<div class="panel"><div class="panel-h">최저시급 참고</div><table class="mini wide"><tr><th>최저시급</th><td class="r">' + won(mw) + ' 원</td></tr><tr><th>월급제 기본급 (209시간)</th><td class="r">' + won(mw * 209) + ' 원</td></tr><tr><th>주휴수당 시간당 (×1/5)</th><td class="r">' + won(Math.round(mw / 5)) + ' 원</td></tr><tr><th>방문요양 최저 지급 시급 (기본+주휴+연차)</th><td class="r b">' + won(Math.ceil((mw + mw / 5 + 615) / 10) * 10) + ' 원</td></tr></table><p class="hint">최저시급은 [업체 정보]에서 바꿀 수 있습니다.</p></div></div>';
      return h;
    }
  });


  // =====================================================
  // 예시 자료 (모두 가상의 이름·번호)
  // =====================================================
  U.act('sample', function () {
    var s = st();
    if ((s.bookTx.length || s.employees.length) && !confirm('지금 자료에 예시 자료를 더할까요?')) return;
    var y = new Date().getFullYear(), m = U.thisMonth(), pm = (function () { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + C.pad(d.getMonth() + 1); })();
    var b1 = { id: S.uid('bb'), alias: '주간보호운영비', bank: '농협', number: '000-0000-0000-01', holder: s.company.name, type: '법인계좌', fund: '수익사업', srv: '주야간보호', status: '정상', openingDate: y + '-01-01', openingBalance: 30000000 };
    var b2 = { id: S.uid('bb'), alias: '방문요양운영비', bank: '농협', number: '000-0000-0000-02', holder: s.company.name, type: '법인계좌', fund: '수익사업', srv: '방문요양', status: '정상', openingDate: y + '-01-01', openingBalance: 15000000 };
    s.bankbooks.push(b1, b2);
    var r1 = { id: S.uid('r'), name: '홍길순(예시)', grade: '3등급', copayType: '일반(15%)', status: '수급중', srv: '주야간보호' };
    var r2 = { id: S.uid('r'), name: '김복동(예시)', grade: '4등급', copayType: '감경(9%)', status: '수급중', srv: '방문요양' };
    s.recipients.push(r1, r2);
    s.employees.push(
      { id: S.uid('e'), name: '박요양(예시)', posi: '요양보호사 1급', contract: '단시간', status: '재직', workStart: y + '-01-02', srv: '방문요양' },
      { id: S.uid('e'), name: '이복지(예시)', posi: '사회복지사', contract: '상용직', status: '재직', workStart: y + '-01-02', srv: '주야간보호', pay: { type: '월급', baseWage: num(s.company.minWage || 10700) * 209 } }
    );
    [pm, m].forEach(function (k) {
      var add = function (day, kind, amount, desc, bb, semok, extra) { S.addBookTx(Object.assign({ date: k + '-' + day, kind: kind, amount: amount, desc: desc, bankbookId: bb.id, fund: '수익사업', srv: bb.srv, semok: semok }, extra || {})); };
      add('05', 'in', 18500000, '국민건강보험공단', b1, '406010101');
      add('05', 'in', 9200000, '국민건강보험공단', b2, '406010101');
      add('10', 'in', 320000, '홍길순보호자', b1, '401010201', { recipientId: r1.id });
      add('10', 'in', 150000, '김복동', b2, '401010201', { recipientId: r2.id });
      add('10', 'out', 6200000, '급여', b1, '501010101');
      add('10', 'out', 5400000, '급여', b2, '501010101');
      add('12', 'out', 980000, '국민건강보험 사회보험료', b1, '501010601');
      add('15', 'out', 1250000, '식자재 마트', b1, '503010801');
      add('20', 'out', 185000, '한국전력', b1, '501030301');
      add('25', 'out', 66000, '사무용품', b2, '');
    });
    s.similarity.push({ id: S.uid('s'), kind: 'out', semok: '501030301', keywords: ['한국전력', '수도', '가스'] }, { id: S.uid('s'), kind: 'in', semok: '406010101', keywords: ['건강보험공단'] });
    U.commit('예시 자료를 넣었습니다. 위쪽 메뉴를 눌러 둘러보세요.');
  });

  // =====================================================
  // 업체 정보
  // =====================================================
  U.page('company/info', {
    title: '업체 정보',
    render: function () {
      var c = st().company, r = st().rates;
      var f = function (k, ph) { return '<input name="' + k + '" value="' + esc(c[k] || '') + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '>'; };
      return '<div class="page-title"><h2>업체 정보</h2></div><p class="red small">빨간색 글씨는 필수 항목 입니다.</p><form id="coForm"><table class="form-grid wide">' +
        '<tr><th class="req">업체명</th><td>' + f('name') + '</td><th class="req">사업자번호</th><td>' + f('bizNo') + '</td><th>장기요양기관번호</th><td>' + f('ltcNo') + '</td></tr>' +
        '<tr><th class="req">대표자명</th><td>' + f('ceo') + '</td><th>법인/주민번호</th><td>' + f('ceoRrn') + '</td><th class="req">대표자 연락처</th><td>' + f('ceoPhone') + '</td></tr>' +
        '<tr><th class="req">전화번호</th><td>' + f('tel') + '</td><th>팩스</th><td>' + f('fax') + '</td><th class="req">이메일</th><td>' + f('email') + '</td></tr>' +
        '<tr><th class="req">산재요율</th><td><input name="r_industrial" class="w60" value="' + r.industrial + '"> %</td><th class="req">인건비비율 수당 처리</th><td><label><input type="radio" name="ratioMode" value="서비스 균등"' + (c.ratioMode !== '요양 집중' ? ' checked' : '') + '>서비스 균등</label> <label><input type="radio" name="ratioMode" value="요양 집중"' + (c.ratioMode === '요양 집중' ? ' checked' : '') + '>요양 집중</label></td><th>관리번호</th><td>' + f('mgmtNo') + '</td></tr>' +
        '<tr><th>정원</th><td>' + f('capacity') + '</td><th>현인원</th><td>' + f('current') + '</td><th>최저시급</th><td><input name="minWage" class="money w90" value="' + won(c.minWage || 10700) + '"> 원</td></tr>' +
        '<tr><th>주소</th><td colspan="5">' + '<input name="zip" class="w90" value="' + esc(c.zip || '') + '" placeholder="우편번호"> <input name="address" class="w-half" value="' + esc(c.address || '') + '" placeholder="주소"> <input name="address2" class="w-third" value="' + esc(c.address2 || '') + '" placeholder="상세주소"></td></tr>' +
        '<tr><th>은행</th><td><select name="bank">' + U.opts(C.BANKS, c.bank, '은행 선택') + '</select></td><th>계좌번호</th><td>' + f('account') + '</td><th>예금주</th><td>' + f('holder') + '</td></tr></table>' +
        '<div class="tabs"><span class="on">회계</span></div><table class="form-grid wide">' +
        '<tr><th>직인</th><td><label class="btn btn-default btn-xs">파일 선택<input type="file" id="sealFile" accept="image/*" hidden></label> ' + (c.seal ? '<img src="' + c.seal + '" class="seal"> <button class="link danger" type="button" data-act="seal-del">삭제</button>' : '') + '</td><th>회계담당자1</th><td>' + f('acct1') + '</td><th>회계담당자2</th><td>' + f('acct2') + '</td></tr>' +
        '<tr><th>수입원</th><td>' + f('incomeOfficer') + '</td><th>지출원</th><td>' + f('expenseOfficer') + '</td><th>프로그램 이름</th><td>' + f('programName', '우리센터 회계관리') + '</td></tr></table>' +
        '<div class="tabs"><span class="on">4대보험 요율 (근로자 부담분, ' + new Date().getFullYear() + '년 기준값)</span></div><table class="form-grid wide">' +
        '<tr><th>국민연금</th><td><input name="r_pension" class="w60" value="' + r.pension + '"> %</td><th>기준소득월액 하한</th><td><input name="r_pensionMinBase" class="money w110" value="' + won(r.pensionMinBase) + '"></td><th>기준소득월액 상한</th><td><input name="r_pensionMaxBase" class="money w110" value="' + won(r.pensionMaxBase) + '"></td></tr>' +
        '<tr><th>건강보험</th><td><input name="r_health" class="w60" value="' + r.health + '"> %</td><th>장기요양 (건강보험료 대비)</th><td><input name="r_ltcRatio" class="w60" value="' + r.ltcRatio + '"> %</td><th>고용보험 (근로자)</th><td><input name="r_employment" class="w60" value="' + r.employment + '"> %</td></tr>' +
        '<tr><th>고용안정·직능 (사업주)</th><td><input name="r_employerEmploymentExtra" class="w60" value="' + r.employerEmploymentExtra + '"> %</td><th>지방소득세 (소득세 대비)</th><td><input name="r_localTaxRatio" class="w60" value="' + r.localTaxRatio + '"> %</td><td colspan="2" class="small">해마다 1월(국민연금 상·하한은 7월)에 바뀌니 확인해 주세요.</td></tr></table>' +
        '<div class="bar right"><button class="btn btn-primary">저장</button></div></form>';
    },
    after: function (root) {
      var form = root.querySelector('#coForm');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var d = U.formData(form), c = st().company;
        Object.keys(d).forEach(function (k) {
          if (k.indexOf('r_') === 0) st().rates[k.slice(2)] = num(d[k]);
          else if (k === 'minWage') c.minWage = num(d[k]);
          else c[k] = d[k];
        });
        U.commit('저장했습니다.');
      });
      root.querySelector('#sealFile').addEventListener('change', function (e) {
        var f = e.target.files[0]; if (!f) return;
        var fr = new FileReader(); fr.onload = function () {
          var img = new Image(); img.onload = function () {
            var cv = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(img.width, img.height));
            cv.width = img.width * k; cv.height = img.height * k; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            st().company.seal = cv.toDataURL('image/png'); U.commit('직인을 저장했습니다.');
          }; img.src = fr.result;
        }; fr.readAsDataURL(f);
      });
    }
  });
  U.act('seal-del', function () { st().company.seal = ''; U.commit(); });

  // =====================================================
  // 백업·복원
  // =====================================================
  U.page('company/backup', {
    title: '백업·복원',
    render: function () {
      var lb = st().lastBackup;
      return U.title('백업·복원') + (window.AutoBackup ? window.AutoBackup.panel() : '') + '<div class="panel"><div class="panel-h">백업 파일 직접 받기</div><p>모든 자료는 <b>이 컴퓨터의 이 브라우저</b>에 저장됩니다. 위의 자동 백업을 쓰지 않는다면, 컴퓨터가 고장 나거나 브라우저 기록을 지울 때를 대비해 <b>매주 한 번 백업 파일을 내려받아</b> 보관하세요.</p>' +
        '<p>마지막 백업: <b>' + esc(lb || '없음') + '</b></p><button class="btn btn-primary" data-act="backup">백업 파일 내려받기 (영수증 사진 포함)</button></div>' +
        '<div class="panel"><div class="panel-h">복원</div><p>다른 컴퓨터로 옮기거나 예전 상태로 되돌릴 때, 백업 파일을 고르면 지금 자료가 그 파일 내용으로 <b>바뀝니다</b>.</p><label class="btn btn-warning">백업 파일로 복원<input type="file" id="restore" accept=".json" hidden></label></div>' +
        '<div class="panel"><div class="panel-h">예시 자료 / 초기화</div><button class="btn btn-default" data-act="sample">예시 자료 넣어보기</button> <button class="btn btn-danger" data-act="reset">모든 자료 지우기</button></div>';
    },
    after: function (root) {
      root.querySelector('#restore').addEventListener('change', function (e) {
        var f = e.target.files[0]; if (!f) return;
        var fr = new FileReader(); fr.onload = async function () {
          try {
            var data = JSON.parse(fr.result);
            if (!data || data.version !== 2 || !Array.isArray(data.bookTx)) throw new Error('형식');
            if (!confirm('지금 자료를 모두 지우고 백업 파일 내용으로 바꿀까요?')) return;
            var rc = data.__receipts || {}; delete data.__receipts;
            S.replace(data);
            for (var k in rc) await window.ReceiptDB.put(k, rc[k]);
            U.render(); U.toast('복원했습니다.');
          } catch (err) { alert('올바른 백업 파일이 아닙니다.'); }
        }; fr.readAsText(f);
      });
    }
  });
  U.act('backup', async function () {
    var data = JSON.parse(JSON.stringify(st()));
    data.__receipts = await window.ReceiptDB.all();
    st().lastBackup = U.today(); S.save();
    U.download((st().company.name || '센터') + '_회계백업_' + U.today() + '.json', JSON.stringify(data), 'application/json');
    U.render();
  });
  U.act('reset', function () {
    if (!confirm('정말 모든 자료를 지울까요? 되돌릴 수 없습니다. 먼저 백업을 받으세요.')) return;
    if (prompt('확인을 위해 "삭제"라고 입력하세요') !== '삭제') return;
    S.reset(); indexedDB.deleteDatabase('center-acnt-receipts'); window.ReceiptDB.db = null; location.hash = '#home'; U.render(); U.toast('모두 지웠습니다.');
  });

  // =====================================================
  // 커뮤니티: 근로계약서, 메모장
  // =====================================================
  var lcYear = new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0);
  function lc() {
    var all = st().laborContracts, mw = num(st().company.minWage) || 10700;
    return all[lcYear] || (all[lcYear] = {
      care: { w1: mw + Math.round(mw / 5) + 615, w2: '' }, careBath: { w1: mw + Math.round(mw / 5) + 615, w2: 50000 }, careFamily: { w1: mw + Math.round(mw / 5) + 615, w2: mw }, nurse: { w1: '', w2: '' },
      dsw: { base: mw * 209, ot: 0, hol: 0, car: 0, meal: 200000, etc: 0 }, dcare: { base: mw * 209, ot: 0, hol: 0, car: 0, meal: 200000, etc: 0 }
    });
  }
  U.page('community/labor', {
    title: '근로계약서',
    render: function () {
      var d = lc();
      var hr = function (k, t, two) { return '<tr><td class="c">' + t + '</td><td><input class="lc-in money w110" data-p="' + k + '.w1" value="' + won(d[k].w1 || 0) + '"> 원</td><td>' + (two ? '<input class="lc-in money w110" data-p="' + k + '.w2" value="' + won(d[k].w2 || 0) + '"> 원' : '-') + '</td><td class="c"><button class="btn btn-primary btn-xs" data-act="lc-print" data-k="' + k + '">인쇄하기</button></td></tr>'; };
      var mon = function (k, t) {
        var x = d[k], tot = ['base', 'ot', 'hol', 'car', 'meal', 'etc'].reduce(function (s, f) { return s + num(x[f]); }, 0);
        return '<div class="panel"><div class="panel-h">' + t + ' (' + lcYear + '년)<span class="grow"></span><button class="btn btn-primary btn-xs" data-act="lc-print" data-k="' + k + '">인쇄하기</button></div><table class="grid"><thead><tr><th>구분</th><th>기본급(주휴포함)</th><th>연장근로수당</th><th>휴일근로수당</th><th>차량보조수당</th><th>식대</th><th>기타수당</th><th>합계</th></tr></thead><tbody><tr><td class="c">지급액</td>' +
          ['base', 'ot', 'hol', 'car', 'meal', 'etc'].map(function (f) { return '<td><input class="lc-in money w90" data-p="' + k + '.' + f + '" value="' + won(x[f] || 0) + '"></td>'; }).join('') + '<td class="r b">' + won(tot) + '</td></tr></tbody></table></div>';
      };
      return U.title('근로계약서') + '<div class="srch"><span class="grow"></span>계약 연도 <select id="lcY">' + U.opts([[lcYear + 1, (lcYear + 1) + '년'], [lcYear, lcYear + '년'], [lcYear - 1, (lcYear - 1) + '년']], lcYear) + '</select></div>' +
        '<div class="panel"><div class="panel-h">1. 재가센터 요양보호사 근로계약서 (' + lcYear + '년)</div><table class="grid"><thead><tr><th>계약서 유형</th><th>기준시급 1</th><th>기준시급 2</th><th>인쇄</th></tr></thead><tbody>' +
        hr('care', '방문요양') + hr('careBath', '방문요양 + 방문목욕 (2: 목욕 1회당)', true) + hr('careFamily', '방문요양 + 가족요양 (2: 가족요양 시급)', true) + hr('nurse', '가족요양') + '</tbody></table></div>' +
        mon('dsw', '2. 주간보호 사회복지사 근로계약서') + mon('dcare', '3. 주간보호 요양보호사 근로계약서') +
        '<p class="hint">고용노동부 표준근로계약서 항목(근로계약기간·근무장소·업무·근로시간·휴일·임금·연차·사회보험·근로계약서 교부)을 바탕으로 만든 양식입니다. 인쇄 후 빈칸을 채워 서명하세요.</p>';
    },
    after: function (root) {
      root.querySelector('#lcY').addEventListener('change', function (e) { lcYear = Number(e.target.value); U.render(); });
      root.querySelectorAll('.lc-in').forEach(function (inp) { inp.addEventListener('change', function () { var p = inp.dataset.p.split('.'); lc()[p[0]][p[1]] = num(inp.value); U.commit(); }); });
    }
  });
  U.act('lc-print', function (el) {
    var k = el.dataset.k, d = lc()[k], c = st().company, hourly = ['care', 'careBath', 'careFamily', 'nurse'].indexOf(k) >= 0;
    var titles = { care: '방문요양 요양보호사', careBath: '방문요양·방문목욕 요양보호사', careFamily: '방문요양·가족요양 요양보호사', nurse: '가족요양 요양보호사', dsw: '주간보호 사회복지사', dcare: '주간보호 요양보호사' };
    var wage = hourly
      ? '<tr><th>임금</th><td>시간급 ' + won(d.w1) + '원 (기본시급·주휴수당·연차수당 포함)' + (num(d.w2) ? '<br>' + (k === 'careBath' ? '방문목욕 1회당 ' : '가족요양 시간급 ') + won(d.w2) + '원' : '') + '<br>연장·야간·휴일 근로 시 통상임금의 50% 가산</td></tr>'
      : '<tr><th>임금</th><td>월 ' + won(['base', 'ot', 'hol', 'car', 'meal', 'etc'].reduce(function (s, f) { return s + num(d[f]); }, 0)) + '원<br>기본급(주휴포함) ' + won(d.base) + '원 · 연장근로수당 ' + won(d.ot) + '원 · 휴일근로수당 ' + won(d.hol) + '원 · 차량보조 ' + won(d.car) + '원 · 식대 ' + won(d.meal) + '원 · 기타 ' + won(d.etc) + '원</td></tr>';
    var body = '<h1>근 로 계 약 서</h1><p class="c">(' + titles[k] + ', ' + lcYear + '년)</p><p>' + esc(c.name) + ' (이하 "사업주")와 ________ (이하 "근로자")은 다음과 같이 근로계약을 체결한다.</p><table>' +
      '<tr><th style="width:20%">근로계약기간</th><td>' + lcYear + '년 ___월 ___일부터 ____년 ___월 ___일까지</td></tr>' +
      '<tr><th>근무장소</th><td>' + esc(c.address || '') + (hourly ? ' 및 수급자 가정' : '') + '</td></tr>' +
      '<tr><th>업무의 내용</th><td>' + (hourly ? '장기요양급여(신체활동·가사·정서지원 등) 제공' : '주야간보호 이용자 ' + (k === 'dsw' ? '사례관리·프로그램 운영' : '요양 서비스 제공')) + '</td></tr>' +
      '<tr><th>소정근로시간</th><td>' + (hourly ? '수급자 급여제공계획에 따라 1일 ___시간, 주 ___시간' : '___시 ___분부터 ___시 ___분까지 (휴게시간 ___시 ___분 ~ ___시 ___분)') + '</td></tr>' +
      '<tr><th>근무일/휴일</th><td>매주 ___일 근무, 주휴일 매주 ___요일</td></tr>' + wage +
      '<tr><th>임금지급일</th><td>매월 ___일 (휴일인 경우 전일 지급), 근로자 명의 예금통장에 입금</td></tr>' +
      '<tr><th>연차유급휴가</th><td>근로기준법에서 정하는 바에 따라 부여</td></tr>' +
      '<tr><th>사회보험 적용</th><td>□ 고용보험 □ 산재보험 □ 국민연금 □ 건강보험</td></tr>' +
      '<tr><th>근로계약서 교부</th><td>사업주는 근로계약을 체결함과 동시에 본 계약서를 사본하여 근로자에게 교부함 (근로기준법 제17조)</td></tr>' +
      '<tr><th>기타</th><td>이 계약에 정함이 없는 사항은 근로기준법령에 의함</td></tr></table>' +
      '<p class="c" style="margin:30px 0">' + lcYear + '년 &nbsp;&nbsp; 월 &nbsp;&nbsp; 일</p><table><tr><th>사업주</th><td>사업체명: ' + esc(c.name) + ' (전화: ' + esc(c.tel || '') + ')<br>주소: ' + esc(c.address || '') + '<br>대표자: ' + esc(c.ceo || '') + ' (서명)</td></tr><tr><th>근로자</th><td>성명: ________ (서명)<br>주소:<br>연락처:</td></tr></table>';
    U.printWin('근로계약서', body);
  });
  U.page('community/memo', {
    title: '메모장',
    render: function () {
      var h = U.title('메모장') + '<form id="mmForm" class="srch"><input name="text" class="grow-in" placeholder="메모를 적고 Enter (예: 3월 시설점검 준비)" required><button class="btn btn-primary btn-sm">추가</button></form><table class="grid"><thead><tr><th style="width:120px">날짜</th><th>내용</th><th style="width:60px"></th></tr></thead><tbody>';
      st().memos.slice().reverse().forEach(function (m) { h += '<tr><td class="c">' + esc(m.date) + '</td><td>' + esc(m.text) + '</td><td class="c"><button class="link danger" data-act="mm-del" data-id="' + m.id + '">삭제</button></td></tr>'; });
      return h + '</tbody></table>';
    },
    after: function (root) { var f = root.querySelector('#mmForm'); f.addEventListener('submit', function (e) { e.preventDefault(); st().memos.push({ id: S.uid('m'), date: U.today(), text: f.text.value }); U.commit(); }); }
  });
  U.act('mm-del', function (el) { st().memos = st().memos.filter(function (m) { return m.id !== el.dataset.id; }); U.commit(); });
})();
