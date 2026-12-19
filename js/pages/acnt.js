/*
 * 회계 메뉴: 전체 내역, 장부 내역, 계좌 관리, 유사세목, 마감, 장부 출력, 시산표, 예산관리
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  // ---------- 영수증 이미지 (IndexedDB에 저장, 용량 제한이 큼) ----------
  var RDB = {
    db: null,
    open: function () {
      if (RDB.db) return Promise.resolve(RDB.db);
      return new Promise(function (res, rej) {
        var r = indexedDB.open('center-acnt-receipts', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('r'); };
        r.onsuccess = function () { RDB.db = r.result; res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
    },
    put: function (k, v) { return RDB.open().then(function (db) { return new Promise(function (res) { var t = db.transaction('r', 'readwrite'); t.objectStore('r').put(v, k); t.oncomplete = res; }); }); },
    get: function (k) { return RDB.open().then(function (db) { return new Promise(function (res) { var q = db.transaction('r').objectStore('r').get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }); }); },
    del: function (k) { return RDB.open().then(function (db) { return new Promise(function (res) { var t = db.transaction('r', 'readwrite'); t.objectStore('r').delete(k); t.oncomplete = res; }); }); },
    all: function () { return RDB.open().then(function (db) { return new Promise(function (res) { var out = {}; var c = db.transaction('r').objectStore('r').openCursor(); c.onsuccess = function () { var cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } else res(out); }; }); }); }
  };
  window.ReceiptDB = RDB;

  function shrinkImage(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), fr = new FileReader();
      fr.onload = function () { img.src = fr.result; };
      img.onload = function () {
        var max = 1100, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = rej; fr.readAsDataURL(file);
    });
  }

  // ---------- 공통 ----------
  function isClosed(date) { var c = st().closes[(date || '').slice(0, 7)]; return !!(c && c.centerAt); }
  function bb(id) { return st().bankbooks.find(function (b) { return b.id === id; }) || {}; }
  function recipName(id) { var r = st().recipients.find(function (x) { return x.id === id; }); return r ? r.name : ''; }
  function bookOpening(bankbookId, before) {
    // 계좌 시작 잔액 + 기준일 이전 거래
    var sum = 0;
    st().bankbooks.forEach(function (b) {
      if (bankbookId && b.id !== bankbookId) return;
      sum += num(b.openingBalance);
    });
    st().bookTx.forEach(function (t) {
      if (bankbookId && t.bankbookId !== bankbookId) return;
      if (t.date < before) sum += C.cashDelta(t);
    });
    return sum;
  }
  function filterBook(f) {
    return st().bookTx.filter(function (t) {
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
      if (f.kind && t.kind !== f.kind) return false;
      if (f.bankbookId && t.bankbookId !== f.bankbookId) return false;
      if (f.fund && t.fund !== f.fund) return false;
      if (f.srv && t.srv !== f.srv) return false;
      if (f.semok && (t.semok || '0' + t.kind) !== f.semok) return false;
      if (f.gwan) { var i = C.semokInfo(t.semok); if (!i || (i.kind + i.gwan) !== f.gwan) return false; }
      if (f.q && String(t.desc || '').indexOf(f.q) < 0) return false;
      if (f.amt && num(t.amount) !== num(f.amt)) return false;
      if (f.recip === '미입력' && t.recipientId) return false;
      if (f.recip && f.recip !== '미입력' && t.recipientId !== f.recip) return false;
      if (f.rcpt && (t.receipt || '') !== f.rcpt) return false;
      return true;
    });
  }

  // =====================================================
  // 전체 내역 (은행 거래 내역 + 장부 거래 내역)
  // =====================================================
  var bankF = { kind: '', from: '', to: '', bankbookId: '', page: 1 };
  var bookF = { kind: '', from: '', to: '', bankbookId: '', fund: '', srv: '', gwan: '', semok: '', q: '', amt: '', recip: '', rcpt: '', page: 1 };
  function initDates(f) { if (!f.from) { f.from = U.thisMonth() + '-01'; f.to = U.today(); } }

  function bankSection() {
    initDates(bankF);
    var list = st().bankTx.filter(function (t) {
      var d = t.datetime.slice(0, 10);
      if (bankF.from && d < bankF.from) return false;
      if (bankF.to && d > bankF.to) return false;
      if (bankF.bankbookId && t.bankbookId !== bankF.bankbookId) return false;
      if (bankF.kind === 'in' && !num(t.in)) return false;
      if (bankF.kind === 'out' && !num(t.out)) return false;
      return true;
    }).sort(function (a, b) { return a.datetime < b.datetime ? 1 : -1; });
    var per = 20, pages = Math.max(1, Math.ceil(list.length / per)); if (bankF.page > pages) bankF.page = pages;
    var view = list.slice((bankF.page - 1) * per, bankF.page * per);
    var h = '<h4 class="sec">은행 거래 내역</h4><div class="srch">' +
      radio('bk_kind', bankF.kind, [['', '전체'], ['in', '입금'], ['out', '출금']]) +
      '<span class="lbl-y">시작일</span><input type="date" id="bk_from" value="' + bankF.from + '"><span class="lbl-y">종료일</span><input type="date" id="bk_to" value="' + bankF.to + '">' +
      '<select id="bk_bb">' + U.bankbookOpts(bankF.bankbookId, '전체 계좌') + '</select>' +
      '<button class="btn btn-info" data-act="bk-search">검색</button>' +
      '<span class="grow"></span><label class="btn btn-success">은행 거래내역 엑셀 올리기<input type="file" id="bk_file" accept=".xlsx,.xls,.csv,.htm,.html" hidden></label></div>' +
      '<div class="bar"><button class="btn btn-primary" data-act="bk-apply">선택 거래 장부에 적용</button><button class="btn btn-danger" data-act="bk-del">선택 삭제</button><span class="hint">은행 홈페이지에서 받은 거래내역 엑셀을 올리면 여기에 쌓입니다. [적용]하면 아래 장부 거래 내역으로 넘어가고, 유사세목 설정에 맞는 세목이 자동으로 들어갑니다.</span></div>' +
      '<table class="grid"><thead><tr><th class="w40">적용<br><input type="checkbox" class="chk-all" data-group="bk-ap"></th><th class="w40">삭제<br><input type="checkbox" class="chk-all" data-group="bk-dl"></th><th>거래일시</th><th>계좌</th><th>입(출)금자정보</th><th>적요</th><th>입금</th><th>출금</th><th>잔액</th></tr></thead><tbody>';
    if (!view.length) h += '<tr><td colspan="9" class="empty">거래 내역이 없습니다. 오른쪽 위 [은행 거래내역 엑셀 올리기]로 올려 주세요.</td></tr>';
    view.forEach(function (t) {
      h += '<tr' + (t.applied ? ' class="applied"' : '') + '><td class="c">' + (t.applied ? '<span class="tag-ok">적용</span>' : '<input type="checkbox" class="bk-ap" value="' + t.id + '">') + '</td>' +
        '<td class="c"><input type="checkbox" class="bk-dl" value="' + t.id + '"></td><td class="c">' + esc(t.datetime) + '</td><td>' + esc(bb(t.bankbookId).alias) + '</td>' +
        '<td>' + esc(t.party) + '</td><td>' + esc(t.memo) + '</td><td class="r in">' + (num(t.in) ? won(t.in) : '0') + '</td><td class="r out">' + (num(t.out) ? won(t.out) : '0') + '</td><td class="r">' + won(t.balance) + '</td></tr>';
    });
    h += '</tbody></table>' + pager('bk', bankF.page, pages);
    return h;
  }

  function bookSection(withBank) {
    initDates(bookF);
    var list = C.sortTx(filterBook(bookF));
    // 계좌별 요약
    var books = bookF.bankbookId ? [bb(bookF.bankbookId)] : st().bankbooks;
    var sumRows = '', T = { open: 0, in: 0, out: 0 };
    books.forEach(function (b) {
      if (!b.id) return;
      var open = bookOpening(b.id, bookF.from);
      var inS = 0, outS = 0;
      filterBook(Object.assign({}, bookF, { bankbookId: b.id, kind: '' })).forEach(function (t) { if (C.isCarry(t)) return; if (t.kind === 'in') inS += num(t.amount); else outS += num(t.amount); });
      T.open += open; T.in += inS; T.out += outS;
      sumRows += '<tr><td>' + esc(b.alias) + '</td><td>' + esc(b.number) + '</td><td class="r">' + won(open) + '</td><td class="r in">' + won(inS) + '</td><td class="r out">' + won(outS) + '</td><td class="r">' + won(open + inS - outS) + '</td></tr>';
    });
    var noBook = st().bookTx.some(function (t) { return !t.bankbookId; });
    // 잔액 계산(날짜순)
    var bal = bookOpening(bookF.bankbookId, bookF.from), balMap = {};
    C.sortTx(st().bookTx.filter(function (t) { return t.date >= bookF.from && t.date <= bookF.to && (!bookF.bankbookId || t.bankbookId === bookF.bankbookId); })).forEach(function (t) {
      bal += C.cashDelta(t); balMap[t.id] = bal;
    });
    list = list.reverse();
    var per = 30, pages = Math.max(1, Math.ceil(list.length / per)); if (bookF.page > pages) bookF.page = pages;
    var view = list.slice((bookF.page - 1) * per, bookF.page * per);
    var recOpts = st().recipients.map(function (r) { return [r.id, r.name]; });
    var gw = []; ['in', 'out'].forEach(function (k) { Object.keys(C.GWAN[k]).forEach(function (g) { gw.push([k + g, (k === 'in' ? '[수입] ' : '[지출] ') + C.GWAN[k][g]]); }); });

    var h = '<h4 class="sec">장부 거래 내역</h4><div class="srch">' +
      radio('bo_kind', bookF.kind, [['', '전체'], ['in', '수입'], ['out', '지출']]) +
      '<span class="lbl-y">시작일</span><input type="date" id="bo_from" value="' + bookF.from + '"><span class="lbl-y">종료일</span><input type="date" id="bo_to" value="' + bookF.to + '">' +
      '<select id="bo_bb">' + U.bankbookOpts(bookF.bankbookId, '전체 계좌') + '</select>' +
      '<select id="bo_fund">' + U.opts(C.FUNDS, bookF.fund, '자금원천 선택') + '</select>' +
      '<select id="bo_srv">' + U.opts(C.SERVICES, bookF.srv, '서비스 선택') + '</select></div><div class="srch">' +
      '<select id="bo_gwan">' + U.opts(gw, bookF.gwan, '관 항목') + '</select>' +
      '<select id="bo_semok" class="w240">' + U.semokOpts(null, bookF.semok, '세목 항목') + '</select>' +
      '<select id="bo_recip">' + U.opts([['미입력', '미입력']].concat(recOpts), bookF.recip, '수급자 전체') + '</select>' +
      '<select id="bo_rcpt">' + U.opts([['생성', '영수증 생성'], ['등록', '영수증 등록'], ['마감', '영수증 마감']], bookF.rcpt, '영수증 전체') + '</select>' +
      '<input id="bo_q" placeholder="적요 검색" value="' + esc(bookF.q) + '"><input id="bo_amt" placeholder="금액 검색" value="' + esc(bookF.amt) + '">' +
      '<button class="btn btn-info" data-act="bo-search">검색</button><span class="grow"></span><button class="btn btn-primary" data-act="bo-manual">수기등록</button></div>' +
      '<div class="bar"><button class="btn btn-default" data-act="bo-excel">거래내역 엑셀</button></div>' +
      '<div class="bar"><button class="btn btn-danger" data-act="bo-del">삭제</button><button class="btn btn-primary" data-act="bo-save">저장</button>' +
      '<button class="btn btn-default" data-act="bo-sim">유사세목처리</button><button class="btn btn-default" data-act="bo-bulk-semok">세목 일괄변경</button>' +
      '<button class="btn btn-default" data-act="bo-bulk-fund">자금원천 일괄변경</button><button class="btn btn-default" data-act="bo-bulk-srv">서비스 일괄변경</button>' +
      '<select id="bo_bulk_recip"><option value="">수급자</option>' + U.opts(recOpts) + '</select>' +
      '<span class="grow"></span><button class="btn btn-success" data-act="bo-rcpt-add">영수증추가(삭제)</button><button class="btn btn-warning" data-act="bo-rcpt-close">영수증마감</button><button class="btn btn-danger" data-act="bo-rcpt-open">영수증마감취소</button></div>' +
      '<table class="grid sum"><thead><tr><th>계좌</th><th>계좌번호</th><th>전 잔액</th><th>수입 합</th><th>지출 합</th><th>잔액</th></tr></thead><tbody>' + sumRows +
      (noBook ? '<tr><td colspan="6" class="hint">계좌가 지정되지 않은 거래가 있습니다. [계좌 관리]에서 계좌를 등록하고 수기등록 때 계좌를 고르세요.</td></tr>' : '') +
      '<tr class="total"><td colspan="2" class="c">합계</td><td class="r">' + won(T.open) + '</td><td class="r in">' + won(T.in) + '</td><td class="r out">' + won(T.out) + '</td><td class="r">' + won(T.open + T.in - T.out) + '</td></tr></tbody></table>' +
      '<table class="grid book"><thead><tr><th class="w30"><input type="checkbox" class="chk-all" data-group="bo-ck"></th><th>거래일자</th><th>구분</th><th>세목</th><th>적요</th><th>수급자</th><th>수입</th><th>지출</th><th>잔액</th><th>자금원천</th><th>서비스</th><th>분할계정</th><th>영수증</th></tr></thead><tbody>';
    if (!view.length) h += '<tr><td colspan="13" class="empty">장부 거래가 없습니다.</td></tr>';
    view.forEach(function (t) {
      var lock = isClosed(t.date) ? ' disabled' : '';
      var und = !t.semok || t.semok.charAt(0) === '0';
      h += '<tr data-id="' + t.id + '"' + (lock ? ' class="locked"' : '') + '><td class="c"><input type="checkbox" class="bo-ck" value="' + t.id + '"></td><td class="c nowrap">' + t.date + '</td>' +
        '<td class="c b ' + t.kind + '">' + (t.kind === 'in' ? '수입' : '지출') + (num(t.amount) < 0 ? '<br><small>반납</small>' : '') + '</td>' +
        '<td><select class="bo-f semok' + (und ? ' undecided' : '') + '" data-k="semok"' + lock + '>' + U.semokOpts(t.kind, t.semok || '0' + t.kind) + '</select>' + (und && t.guess ? '<div class="guess' + (t.guess.sure ? '' : ' weak') + '">추천: ' + esc(guessText(t.guess)) + (t.guess.sure ? '' : ' (확인 필요)') + '</div>' : '') + '</td>' +
        '<td><input class="bo-f" data-k="desc" value="' + esc(t.desc) + '"' + lock + '></td>' +
        '<td><select class="bo-f w90" data-k="recipientId"' + lock + '>' + U.opts(recOpts, t.recipientId, '이름') + '</select></td>' +
        '<td class="r in">' + (t.kind === 'in' ? won(t.amount) : '') + '</td><td class="r out">' + (t.kind === 'out' ? won(t.amount) : '') + '</td><td class="r">' + (balMap[t.id] !== undefined ? won(balMap[t.id]) : '') + '</td>' +
        '<td><select class="bo-f w80" data-k="fund"' + lock + '>' + U.opts(C.FUNDS, t.fund || '수익사업') + '</select></td>' +
        '<td><select class="bo-f w90" data-k="srv"' + lock + '>' + U.opts(C.SERVICES, t.srv) + '</select></td>' +
        '<td class="c nowrap"><button class="btn btn-xs" data-act="bo-split" data-id="' + t.id + '"' + lock + '>분할</button><button class="btn btn-xs" data-act="bo-return" data-id="' + t.id + '"' + lock + '>반환</button></td>' +
        '<td class="c">' + (t.receipt ? '<button class="link" data-act="rcpt-view" data-id="' + t.id + '">' + esc(t.receipt) + '</button>' : '') + '</td></tr>';
    });
    h += '</tbody></table>' + pager('bo', bookF.page, pages);
    return h;
  }

  function radio(name, val, list) {
    return '<span class="radios">' + list.map(function (x) {
      return '<label><input type="radio" name="' + name + '" value="' + x[0] + '"' + (val === x[0] ? ' checked' : '') + '>' + x[1] + '</label>';
    }).join('') + '</span>';
  }
  function pager(key, pg, pages) {
    if (pages <= 1) return '';
    var h = '<div class="pager no-print">';
    for (var i = 1; i <= pages; i++) h += '<button class="' + (i === pg ? 'on' : '') + '" data-act="page" data-key="' + key + '" data-p="' + i + '">' + i + '</button>';
    return h + '</div>';
  }

  function bindBankSearch(root) {
    var f = function () {
      bankF.kind = (root.querySelector('input[name=bk_kind]:checked') || {}).value || '';
      bankF.from = root.querySelector('#bk_from').value; bankF.to = root.querySelector('#bk_to').value;
      bankF.bankbookId = root.querySelector('#bk_bb').value;
    };
    U.act('bk-search', function () { f(); bankF.page = 1; U.render(); });
    var file = root.querySelector('#bk_file');
    if (file) file.addEventListener('change', function () { importBank(file.files[0]); file.value = ''; });
  }
  function bindBookSearch(root) {
    var f = function () {
      bookF.kind = (root.querySelector('input[name=bo_kind]:checked') || {}).value || '';
      ['from', 'to'].forEach(function (k) { bookF[k] = root.querySelector('#bo_' + k).value; });
      bookF.bankbookId = root.querySelector('#bo_bb').value; bookF.fund = root.querySelector('#bo_fund').value; bookF.srv = root.querySelector('#bo_srv').value;
      bookF.gwan = root.querySelector('#bo_gwan').value; bookF.semok = root.querySelector('#bo_semok').value;
      bookF.recip = root.querySelector('#bo_recip').value; bookF.rcpt = root.querySelector('#bo_rcpt').value;
      bookF.q = root.querySelector('#bo_q').value.trim(); bookF.amt = root.querySelector('#bo_amt').value.trim();
    };
    U.act('bo-search', function () { f(); bookF.page = 1; U.render(); });
    root.querySelectorAll('.bo-f').forEach(function (el) {
      el.addEventListener('change', function () {
        var id = el.closest('tr').dataset.id, t = st().bookTx.find(function (x) { return x.id === id; });
        var v = el.value; if (el.dataset.k === 'semok' && v.charAt(0) === '0') v = '';
        t[el.dataset.k] = v; S.save();
        if (el.dataset.k === 'semok') el.classList.toggle('undecided', !v);
      });
    });
  }
  function checked(cls) { return Array.prototype.map.call(document.querySelectorAll('.' + cls + ':checked'), function (c) { return c.value; }); }
  function selTx() {
    var ids = checked('bo-ck');
    if (!ids.length) { U.toast('먼저 왼쪽 네모 칸을 체크해 주세요.'); return null; }
    var list = st().bookTx.filter(function (t) { return ids.indexOf(t.id) >= 0; });
    if (list.some(function (t) { return isClosed(t.date); })) { U.toast('마감된 달의 거래는 바꿀 수 없습니다. [마감 관리]에서 마감을 취소하세요.'); return null; }
    return list;
  }

  async function importBank(file) {
    if (!file) return;
    if (!st().bankbooks.length) { alert('먼저 [회계 > 계좌 관리]에서 계좌를 등록해 주세요.'); return; }
    var bookId = st().bankbooks.length === 1 ? st().bankbooks[0].id : null;
    if (!bookId) {
      var names = st().bankbooks.map(function (b, i) { return (i + 1) + '. ' + b.alias + ' (' + b.number + ')'; }).join('\n');
      var pickNo = prompt('어느 계좌의 거래내역인가요? 번호를 입력하세요.\n' + names, '1');
      var bk = st().bankbooks[Number(pickNo) - 1]; if (!bk) return; bookId = bk.id;
    }
    var rows;
    try { rows = await window.XlsxLite.read(file); }
    catch (e) { alert(e.message === 'OLD_XLS' ? '옛날 엑셀(.xls) 형식입니다. 엑셀에서 열어 [다른 이름으로 저장 → Excel 통합 문서(.xlsx)]로 바꾼 뒤 올려 주세요.' : '파일을 읽지 못했습니다.'); return; }
    var tb = C.tableToObjects(rows, ['거래일|일자|거래일시', '입금|맡기신|받은', '출금|찾으신|보낸|지급']);
    if (!tb) { alert('거래일자·입금·출금 칸이 있는 표를 찾지 못했습니다. 은행에서 받은 거래내역 파일인지 확인해 주세요.'); return; }
    var added = 0, dup = 0;
    tb.rows.forEach(function (o) {
      var d = C.normDate(C.pick(o, ['거래일시', '거래일자', '거래일', '일자']));
      if (!d) return;
      var tm = C.normTime(C.pick(o, ['거래시간', '시간', '거래일시']) || '');
      var inA = num(C.pick(o, ['입금액', '입금(원)', '맡기신금액', '받은금액', '입금']));
      var outA = num(C.pick(o, ['출금액', '출금(원)', '찾으신금액', '보낸금액', '지급액', '출금']));
      if (!inA && !outA) return;
      var bal = num(C.pick(o, ['거래후잔액', '잔액']));
      var party = String(C.pick(o, ['입금자', '보낸분', '받는분', '의뢰인', '거래기록사항', '기재내용', '내용', '적요']) || '').trim();
      var memo = String(C.pick(o, ['거래내용', '적요', '거래구분', '구분', '취급점', '거래점']) || '').trim();
      var dt = d + (tm ? ' ' + tm.slice(0, 5) : '');
      var key = bookId + '|' + dt + '|' + inA + '|' + outA + '|' + bal;
      if (st().bankTx.some(function (x) { return x.key === key; })) { dup++; return; }
      st().bankTx.push({ id: S.uid('k'), key: key, bankbookId: bookId, datetime: dt, party: party, memo: memo === party ? '' : memo, in: inA, out: outA, balance: bal, applied: false });
      added++;
    });
    S.save(); U.render();
    alert(added + '건을 올렸습니다.' + (dup ? ' (이미 있는 ' + dup + '건은 건너뜀)' : '') + '\n확인한 거래를 체크하고 [선택 거래 장부에 적용]을 누르세요.');
  }

  U.act('bk-apply', function () {
    var ids = checked('bk-ap'); if (!ids.length) { U.toast('적용할 거래를 체크해 주세요.'); return; }
    var n = 0;
    st().bankTx.forEach(function (t) {
      if (ids.indexOf(t.id) < 0 || t.applied) return;
      var kind = num(t.in) ? 'in' : 'out', d = t.datetime.slice(0, 10);
      if (isClosed(d)) return;
      var b = bb(t.bankbookId), text = (t.party || '') + ' ' + (t.memo || '');
      var tx = S.addBookTx({ date: d, kind: kind, amount: kind === 'in' ? num(t.in) : num(t.out), desc: t.party || t.memo, bankbookId: t.bankbookId, fund: b.fund || '수익사업', srv: b.srv || '', semok: C.classify(text, kind, st().similarity), bankTxId: t.id });
      // 수급자 이름이 입금자와 같으면 자동 연결
      var rc = st().recipients.find(function (r) { return r.name && text.indexOf(r.name) >= 0; });
      if (rc && kind === 'in') tx.recipientId = rc.id;
      t.applied = true; t.bookTxId = tx.id; n++;
    });
    var g = n ? runGuess() : 0;
    U.commit(n + '건을 장부에 적용했습니다.' + (g ? ' 세목이 비어 있는 ' + g + '건에는 추천 세목을 붙였습니다.' : ''));
  });
  U.act('bk-del', function () {
    var ids = checked('bk-dl'); if (!ids.length) { U.toast('삭제할 거래를 체크해 주세요.'); return; }
    if (!confirm(ids.length + '건의 은행 거래를 목록에서 지울까요? (장부에 적용된 거래는 장부에 그대로 남습니다)')) return;
    st().bankTx = st().bankTx.filter(function (t) { return ids.indexOf(t.id) < 0; }); U.commit('삭제했습니다.');
  });
  U.act('page', function (el) { (el.dataset.key === 'bk' ? bankF : bookF).page = Number(el.dataset.p); U.render(); });

  U.act('bo-manual', function () { openManual(); });
  function openManual(tx) {
    var t = tx || { date: U.today(), kind: 'out', bankbookId: (st().bankbooks[0] || {}).id, fund: '수익사업', srv: (st().bankbooks[0] || {}).srv };
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" id="manForm" class="dlg"><h3>수기등록</h3><table class="form">' +
      '<tr><th>구분</th><td><label><input type="radio" name="kind" value="in"' + (t.kind === 'in' ? ' checked' : '') + '>수입</label> <label><input type="radio" name="kind" value="out"' + (t.kind === 'out' ? ' checked' : '') + '>지출</label></td></tr>' +
      '<tr><th>거래일자</th><td><input type="date" name="date" required value="' + t.date + '"></td></tr>' +
      '<tr><th>계좌</th><td><select name="bankbookId">' + U.bankbookOpts(t.bankbookId, '현금(계좌 없음)') + '</select></td></tr>' +
      '<tr><th>세목</th><td><select name="semok" id="manSemok">' + U.semokOpts(t.kind, t.semok) + '</select></td></tr>' +
      '<tr><th>적요</th><td><input name="desc" required value="' + esc(t.desc || '') + '"></td></tr>' +
      '<tr><th>금액</th><td><input name="amount" class="money" required value="' + (t.amount ? won(t.amount) : '') + '"></td></tr>' +
      '<tr><th>자금원천</th><td><select name="fund">' + U.opts(C.FUNDS, t.fund) + '</select></td></tr>' +
      '<tr><th>서비스</th><td><select name="srv">' + U.opts(C.SERVICES, t.srv, '선택') + '</select></td></tr>' +
      '<tr><th>수급자</th><td><select name="recipientId">' + U.opts(st().recipients.map(function (r) { return [r.id, r.name]; }), t.recipientId, '없음') + '</select></td></tr>' +
      '</table><div class="dlg-btns"><button class="btn btn-primary" value="ok">저장</button><button class="btn btn-default" value="cancel" formnovalidate>닫기</button></div></form>';
    var form = dlg.querySelector('form');
    form.querySelectorAll('input[name=kind]').forEach(function (r) { r.addEventListener('change', function () { form.querySelector('#manSemok').innerHTML = U.semokOpts(r.value); }); });
    dlg.onclose = function () {
      if (dlg.returnValue !== 'ok') return;
      var d = U.formData(form); d.amount = num(d.amount);
      if (!d.amount) return;
      if (isClosed(d.date)) { alert('마감된 달입니다.'); return; }
      if (d.semok.charAt(0) === '0') d.semok = '';
      S.addBookTx(d); U.commit('등록했습니다.');
    };
    dlg.showModal();
  }
  U.act('bo-del', function () {
    var list = selTx(); if (!list) return;
    if (!confirm(list.length + '건을 장부에서 지울까요?')) return;
    var ids = list.map(function (t) { return t.id; });
    st().bankTx.forEach(function (b) { if (ids.indexOf(b.bookTxId) >= 0) { b.applied = false; b.bookTxId = null; } });
    st().bookTx = st().bookTx.filter(function (t) { return ids.indexOf(t.id) < 0; });
    ids.forEach(function (id) { RDB.del(id); });
    U.commit('삭제했습니다. (은행 거래 내역에서 다시 적용할 수 있습니다)');
  });
  U.act('bo-save', function () { S.save(); U.toast('저장했습니다.'); });
  U.act('bo-sim', function () {
    var n = 0;
    filterBook(bookF).forEach(function (t) {
      if (t.semok || isClosed(t.date)) return;
      var b = st().bankTx.find(function (x) { return x.id === t.bankTxId; }) || {};
      var s = C.classify((t.desc || '') + ' ' + (b.party || '') + ' ' + (b.memo || ''), t.kind, st().similarity);
      if (s) { t.semok = s; n++; }
    });
    U.commit('세목 미정 거래 중 ' + n + '건에 유사세목을 넣었습니다.');
  });
  function bulk(field, label, listFn) {
    var list = selTx(); if (!list) return;
    var kinds = list.map(function (t) { return t.kind; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    var dlg = document.getElementById('dlg');
    var sel = field === 'semok' ? (kinds.length > 1 ? null : U.semokOpts(kinds[0])) : U.opts(listFn());
    if (!sel) { U.toast('수입과 지출을 따로 골라 주세요.'); return; }
    dlg.innerHTML = '<form method="dialog" class="dlg"><h3>' + label + ' 일괄변경 (' + list.length + '건)</h3><select id="bulkSel">' + sel + '</select><div class="dlg-btns"><button class="btn btn-primary" value="ok">변경</button><button class="btn btn-default" value="cancel">닫기</button></div></form>';
    dlg.onclose = function () {
      if (dlg.returnValue !== 'ok') return;
      var v = dlg.querySelector('#bulkSel').value; if (field === 'semok' && v.charAt(0) === '0') v = '';
      list.forEach(function (t) { t[field] = v; }); U.commit('변경했습니다.');
    };
    dlg.showModal();
  }
  U.act('bo-bulk-semok', function () { bulk('semok', '세목'); });
  U.act('bo-bulk-fund', function () { bulk('fund', '자금원천', function () { return C.FUNDS; }); });
  U.act('bo-bulk-srv', function () { bulk('srv', '서비스', function () { return C.SERVICES; }); });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'bo_bulk_recip' || !e.target.value) return;
    var list = selTx(); if (!list) { e.target.value = ''; return; }
    list.forEach(function (t) { t.recipientId = e.target.value; }); U.commit('수급자를 넣었습니다.');
  });
  U.act('bo-split', function (el) {
    var t = st().bookTx.find(function (x) { return x.id === el.dataset.id; });
    var v = prompt('나눌 금액을 입력하세요. (전체 ' + won(t.amount) + '원)\n입력한 금액이 새 줄로 떨어져 나가고, 나머지는 이 줄에 남습니다.');
    var a = num(v); if (!a) return;
    if (a <= 0 || a >= num(t.amount)) { alert('0보다 크고 전체 금액보다 작게 입력해 주세요.'); return; }
    t.amount = num(t.amount) - a;
    var n = Object.assign({}, t, { id: null, seq: null, amount: a, splitFrom: t.id, receipt: '' });
    S.addBookTx(n); U.commit('분할했습니다. 새 줄의 세목을 골라 주세요.');
  });
  U.act('bo-return', function (el) {
    var t = st().bookTx.find(function (x) { return x.id === el.dataset.id; });
    var v = prompt((t.kind === 'in' ? '수입' : '지출') + ' 반납(반환) 금액과 날짜를 입력하세요.\n예: 50000,' + U.today(), won(t.amount) + ',' + U.today());
    if (!v) return;
    var parts = v.split(','), a = num(parts[0]), d = C.normDate(parts.slice(1).join(',')) || U.today();
    if (!a) return;
    S.addBookTx({ date: d, kind: t.kind, amount: -a, desc: (t.desc || '') + ' (반납)', bankbookId: t.bankbookId, fund: t.fund, srv: t.srv, semok: t.semok, recipientId: t.recipientId, returnOf: t.id });
    U.commit((t.kind === 'in' ? '수입반납' : '지출반납') + '을 등록했습니다.');
  });
  U.act('bo-excel', function () {
    var rows = [['거래일자', '구분', '관', '항', '목', '세목', '적요', '수급자', '수입', '지출', '계좌', '자금원천', '서비스', '영수증']];
    C.sortTx(filterBook(bookF)).forEach(function (t) {
      var i = C.semokInfo(t.semok) || {};
      rows.push([t.date, t.kind === 'in' ? '수입' : '지출', i.gwanName, i.hangName, i.mokName, i.name || U.semokName(''), t.desc, recipName(t.recipientId), t.kind === 'in' ? t.amount : '', t.kind === 'out' ? t.amount : '', bb(t.bankbookId).alias, t.fund, t.srv, t.receipt]);
    });
    U.csv('장부거래내역_' + bookF.from + '_' + bookF.to + '.csv', rows);
  });
  U.act('bo-rcpt-add', function () {
    var list = selTx(); if (!list) return;
    if (list.some(function (t) { return t.receipt === '마감'; })) { U.toast('영수증이 마감된 거래가 있습니다. 먼저 마감을 취소하세요.'); return; }
    if (list.every(function (t) { return t.receipt; })) {
      if (!confirm('선택한 ' + list.length + '건의 영수증을 지울까요?')) return;
      list.forEach(function (t) { t.receipt = ''; RDB.del(t.id); }); U.commit('영수증을 지웠습니다.'); return;
    }
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async function () {
      var f = inp.files[0];
      if (f) { var img = await shrinkImage(f); for (var i = 0; i < list.length; i++) { await RDB.put(list[i].id, img); list[i].receipt = '등록'; } }
      U.commit(f ? '영수증 사진을 붙였습니다.' : '');
    };
    if (confirm('영수증 사진 파일을 붙일까요?\n[확인] 사진 고르기 / [취소] 사진 없이 "생성" 표시만 하기')) inp.click();
    else { list.forEach(function (t) { if (!t.receipt) t.receipt = '생성'; }); U.commit('영수증 생성 표시를 했습니다. (지출결의서 출력 시 영수증 칸이 만들어집니다)'); }
  });
  U.act('bo-rcpt-close', function () { var l = selTx(); if (!l) return; l.forEach(function (t) { if (t.receipt) t.receipt = '마감'; }); U.commit('영수증을 마감했습니다.'); });
  U.act('bo-rcpt-open', function () { var ids = checked('bo-ck'); st().bookTx.forEach(function (t) { if (ids.indexOf(t.id) >= 0 && t.receipt === '마감') t.receipt = '등록'; }); U.commit('영수증 마감을 취소했습니다.'); });
  U.act('rcpt-view', function (el) {
    RDB.get(el.dataset.id).then(function (img) {
      var dlg = document.getElementById('dlg');
      dlg.innerHTML = '<form method="dialog" class="dlg"><h3>영수증</h3>' + (img ? '<img src="' + img + '" style="max-width:70vw;max-height:70vh">' : '<p>붙인 사진이 없습니다.</p>') + '<div class="dlg-btns"><button class="btn btn-default">닫기</button></div></form>';
      dlg.onclose = null; dlg.showModal();
    });
  });

  function afterCommon(root) {
    root.querySelectorAll('.chk-all').forEach(function (c) {
      c.addEventListener('change', function () { root.querySelectorAll('.' + c.dataset.group).forEach(function (x) { x.checked = c.checked; }); });
    });
  }

  U.page('acnt/transInfo', {
    title: '전체 내역',
    render: function () { return U.withSide('회계', U.title('전체 내역') + bankSection() + '<hr class="gap">' + bookSection()); },
    after: function (root) { bindBankSearch(root); bindBookSearch(root); afterCommon(root); }
  });
  U.page('acnt/book', {
    title: '장부 내역',
    render: function () { return U.withSide('회계', U.title('장부 내역') + bookSection()); },
    after: function (root) { bindBookSearch(root); afterCommon(root); }
  });

  // =====================================================
  // 계좌 관리
  // =====================================================
  U.page('acnt/bankbook', {
    title: '계좌 관리',
    render: function () {
      var h = U.title('계좌리스트', '계좌관리') + '<div class="bar"><button class="link" data-act="bb-new">계좌 등록</button></div>' +
        '<table class="grid"><thead><tr><th>계좌별칭</th><th>은행</th><th>계좌번호</th><th>예금주</th><th>계좌타입</th><th>자금원천</th><th>서비스</th><th>시작 잔액</th><th>Status</th><th></th></tr></thead><tbody>';
      if (!st().bankbooks.length) h += '<tr><td colspan="10" class="empty">등록된 계좌가 없습니다. [계좌 등록]을 눌러 운영비 통장을 등록하세요.</td></tr>';
      st().bankbooks.forEach(function (b) {
        h += '<tr><td><button class="link" data-act="bb-edit" data-id="' + b.id + '">' + esc(b.alias) + '</button></td><td>' + esc(b.bank) + '</td><td>' + esc(b.number) + '</td><td>' + esc(b.holder) + '</td><td>' + esc(b.type) + '</td><td>' + esc(b.fund) + '</td><td>' + esc(b.srv) + '</td><td class="r">' + won(b.openingBalance) + ' <small>(' + esc(b.openingDate) + ')</small></td><td>' + esc(b.status) + '</td>' +
          '<td><button class="link danger" data-act="bb-del" data-id="' + b.id + '">삭제</button></td></tr>';
      });
      return U.withSide('회계', h + '</tbody></table>');
    }
  });
  function bbForm(b) {
    b = b || { type: '법인계좌', fund: '수익사업', status: '정상', openingDate: new Date().getFullYear() + '-01-01' };
    var dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" class="dlg" id="bbForm"><h3>계좌 ' + (b.id ? '수정' : '등록') + '</h3><table class="form">' +
      '<tr><th>계좌별칭</th><td><input name="alias" required value="' + esc(b.alias || '') + '" placeholder="예: 주간보호운영비"></td></tr>' +
      '<tr><th>은행</th><td><select name="bank">' + U.opts(C.BANKS, b.bank, '은행 선택') + '</select></td></tr>' +
      '<tr><th>계좌번호</th><td><input name="number" required value="' + esc(b.number || '') + '"></td></tr>' +
      '<tr><th>예금주</th><td><input name="holder" value="' + esc(b.holder || st().company.name) + '"></td></tr>' +
      '<tr><th>계좌타입</th><td><select name="type">' + U.opts(['법인계좌', '개인계좌', '후원금계좌'], b.type) + '</select></td></tr>' +
      '<tr><th>자금원천</th><td><select name="fund">' + U.opts(C.FUNDS, b.fund) + '</select></td></tr>' +
      '<tr><th>서비스</th><td><select name="srv">' + U.opts(C.SERVICES, b.srv, '선택') + '</select></td></tr>' +
      '<tr><th>시작일</th><td><input type="date" name="openingDate" value="' + esc(b.openingDate) + '"> <small>이 프로그램으로 장부를 쓰기 시작한 날</small></td></tr>' +
      '<tr><th>시작 잔액</th><td><input name="openingBalance" class="money" value="' + won(b.openingBalance || 0) + '"> <small>시작일 아침의 통장 잔액</small></td></tr>' +
      '<tr><th>Status</th><td><select name="status">' + U.opts(['정상', '해지'], b.status) + '</select></td></tr>' +
      '</table><div class="dlg-btns"><button class="btn btn-primary" value="ok">저장</button><button class="btn btn-default" value="cancel" formnovalidate>닫기</button></div></form>';
    dlg.onclose = function () {
      if (dlg.returnValue !== 'ok') return;
      var d = U.formData(dlg.querySelector('form')); d.openingBalance = num(d.openingBalance);
      if (b.id) Object.assign(b, d); else { d.id = S.uid('bb'); st().bankbooks.push(d); }
      U.commit('저장했습니다.');
    };
    dlg.showModal();
  }
  U.act('bb-new', function () { bbForm(); });
  U.act('bb-edit', function (el) { bbForm(st().bankbooks.find(function (b) { return b.id === el.dataset.id; })); });
  U.act('bb-del', function (el) {
    if (st().bookTx.some(function (t) { return t.bankbookId === el.dataset.id; })) { alert('이 계좌로 등록된 장부 거래가 있어 지울 수 없습니다. Status를 "해지"로 바꿔 주세요.'); return; }
    if (!confirm('계좌를 지울까요?')) return;
    st().bankbooks = st().bankbooks.filter(function (b) { return b.id !== el.dataset.id; }); U.commit();
  });

  // =====================================================
  // 유사세목 설정
  // =====================================================
  function simPage(kind) {
    var rules = st().similarity;
    var h = U.title((kind === 'in' ? '세입' : '세출') + ' 유사세목 설정 (업체별)') +
      '<p class="hint">은행 거래의 입(출)금자정보나 적요에 아래 단어가 들어 있으면, 장부에 적용할 때 그 세목이 자동으로 들어갑니다. 여러 단어는 쉼표(,)로 나눠 쓰세요. 예: 국민건강보험공단, 건보</p>' +
      '<table class="grid"><thead><tr><th>관</th><th>항</th><th>목</th><th>세목</th><th style="width:40%">설정 (단어)</th></tr></thead><tbody>';
    var lastG = '', lastH = '', lastM = '';
    C.semoks(kind).forEach(function (s) {
      var r = rules.find(function (x) { return x.semok === s.code; }) || {};
      h += '<tr><td>' + (s.gwanName !== lastG ? s.gwan + '. ' + esc(s.gwanName) : '') + '</td><td>' + (s.hangName + s.gwan !== lastH ? esc(s.hangName) : '') + '</td><td>' + (s.mok !== lastM ? s.mok + ' ' + esc(s.mokName) : '') + '</td>' +
        '<td>' + s.code + ' ' + esc(s.name) + '</td><td><input class="sim-in" data-semok="' + s.code + '" value="' + esc((r.keywords || []).join(', ')) + '"></td></tr>';
      lastG = s.gwanName; lastH = s.hangName + s.gwan; lastM = s.mok;
    });
    return U.withSide('회계', h + '</tbody></table>');
  }
  function simAfter(kind) {
    return function (root) {
      root.querySelectorAll('.sim-in').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var kws = inp.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
          st().similarity = st().similarity.filter(function (r) { return r.semok !== inp.dataset.semok; });
          if (kws.length) st().similarity.push({ id: S.uid('s'), kind: kind, semok: inp.dataset.semok, keywords: kws });
          S.save(); U.toast('저장했습니다.');
        });
      });
    };
  }
  U.page('acnt/simIn', { title: '유사세목(세입) 설정', render: function () { return simPage('in'); }, after: simAfter('in') });
  U.page('acnt/simOut', { title: '유사세목(세출) 설정', render: function () { return simPage('out'); }, after: simAfter('out') });

  // =====================================================
  // 마감 관리
  // =====================================================
  var closeYear = new Date().getFullYear();
  U.page('acnt/close', {
    title: '마감 관리',
    render: function () {
      var h = U.title('마감 관리') + '<div class="srch"><span class="lbl">회계년도</span><select id="clYear">' + U.yearOpts(closeYear) + '</select></div>' +
        '<p class="hint">업체 마감을 하면 그 달 장부를 고칠 수 없습니다. 시설장 확인까지 끝나면 장부를 출력해 보관하세요.</p>' +
        '<table class="grid"><thead><tr><th rowspan="2">년 월</th><th colspan="3">업체 마감</th><th colspan="3">시설장 확인</th><th colspan="2">장부 출력</th></tr><tr><th>마감일</th><th>마감</th><th></th><th>확인일</th><th>확인</th><th></th><th>장부출력1</th><th>장부출력2</th></tr></thead><tbody>';
      for (var m = 1; m <= 12; m++) {
        var k = closeYear + '-' + C.pad(m), c = st().closes[k] || {};
        h += '<tr><td class="c">' + closeYear + '년 ' + C.pad(m) + '월</td><td class="c">' + esc(c.centerAt || '') + '</td><td class="c">' + (c.centerAt ? '마감' : '') + '</td>' +
          '<td class="c"><button class="btn btn-xs" data-act="cl-center" data-k="' + k + '">' + (c.centerAt ? '취소' : '마감') + '</button></td>' +
          '<td class="c">' + esc(c.adminAt || '') + '</td><td class="c">' + (c.adminAt ? '확인' : '') + '</td><td class="c">' + (c.centerAt ? '<button class="btn btn-xs" data-act="cl-admin" data-k="' + k + '">' + (c.adminAt ? '취소' : '확인') + '</button>' : '') + '</td>' +
          '<td class="c"><a href="#acnt/output?m=' + k + '">출력</a></td><td class="c"><a href="#acnt/output?m=' + k + '&t=2">품의서</a></td></tr>';
      }
      return U.withSide('회계', h + '</tbody></table>');
    },
    after: function (root) { root.querySelector('#clYear').addEventListener('change', function (e) { closeYear = Number(e.target.value); U.render(); }); }
  });
  U.act('cl-center', function (el) {
    var c = st().closes[el.dataset.k] || (st().closes[el.dataset.k] = {});
    if (c.centerAt) { if (!confirm('마감을 취소할까요?')) return; c.centerAt = ''; c.adminAt = ''; }
    else {
      var und = st().bookTx.filter(function (t) { return t.date.slice(0, 7) === el.dataset.k && !t.semok; }).length;
      if (und && !confirm('세목이 정해지지 않은 거래가 ' + und + '건 있습니다. 그래도 마감할까요?')) return;
      c.centerAt = U.today();
    }
    U.commit();
  });
  U.act('cl-admin', function (el) { var c = st().closes[el.dataset.k]; c.adminAt = c.adminAt ? '' : U.today(); U.commit(); });

  // =====================================================
  // 장부 출력
  // =====================================================
  var outF = { y: new Date().getFullYear(), m: new Date().getMonth() + 1, srv: '', cover: true, img: true };
  U.page('acnt/output', {
    title: '장부 출력',
    render: function () {
      var pm = U.param('m'); if (pm) { outF.y = Number(pm.slice(0, 4)); outF.m = Number(pm.slice(5, 7)); }
      var k = outF.y + '-' + C.pad(outF.m);
      var rc = st().receiptsClosed[k];
      var btn = function (id, t) { return '<label class="tile"><input type="checkbox" class="out-ck" value="' + id + '"> ' + t + '</label>'; };
      var h = U.title('장부 출력') + '<div class="srch"><select id="ouY">' + U.yearOpts(outF.y) + '</select><select id="ouM">' + U.monthOpts(outF.m) + '</select>' +
        '<select id="ouS">' + U.opts(C.SERVICES, outF.srv, '서비스 선택') + '</select>' +
        '<label><input type="checkbox" id="ouCover"' + (outF.cover ? ' checked' : '') + '> 표지사용</label><label><input type="checkbox" id="ouImg"' + (outF.img ? ' checked' : '') + '> 그림출력</label>' +
        '<span class="grow"></span><button class="btn btn-default" data-act="out-all">전체 체크</button><button class="btn btn-default" data-act="out-print">인쇄</button></div>' +
        '<div class="bar right"><button class="btn btn-default" data-act="out-cash-x">현금출납부 엑셀</button><button class="btn btn-default" data-act="out-ledger-x">총계정원장 엑셀</button></div>' +
        '<div class="panel"><div class="panel-h">장부출력1</div><div class="tiles">' + btn('settleIn', '세입결산서') + btn('settleOut', '세출결산서') + btn('cash', '현금출납부 (전체)') + btn('ledger', '총계정원장 (전체)') +
        btn('vIn', '수입결의서') + btn('vInRet', '수입반납결의서') + btn('vOut', '지출결의서') + btn('vOutRet', '지출반납결의서') + '</div></div>' +
        '<div class="panel"><div class="panel-h">장부출력2</div><div class="tiles">' + btn('pumui', '품의서') + '</div></div>' +
        '<div class="bar"><button class="btn btn-success" data-act="out-p1">장부출력 1</button><button class="btn btn-warning" data-act="out-p2">장부출력 2(품의서)</button></div>' +
        '<div class="panel"><div class="panel-h">영수증관리(' + outF.y + '.' + C.pad(outF.m) + ')<span class="grow"></span><button class="btn btn-primary btn-sm" data-act="out-rcpt">영수증출력</button><button class="btn btn-primary btn-sm" data-act="out-vout-r">지출결의서(영수증포함)</button><button class="btn btn-primary btn-sm" data-act="out-pv-r">품의서·지출결의서(영수증포함)</button></div>' +
        '<table class="grid"><thead><tr><th colspan="3">영수증 마감</th></tr><tr><th>마감일</th><th>마감</th><th></th></tr></thead><tbody><tr><td class="c">' + esc(rc || '') + '</td><td class="c">' + (rc ? '마감' : '') + '</td><td class="c"><button class="btn btn-xs" data-act="out-rc-close">' + (rc ? '취소' : '마감') + '</button></td></tr></tbody></table></div>';
      return U.withSide('회계', h);
    },
    after: function (root) {
      var f = function () { outF.y = Number(root.querySelector('#ouY').value); outF.m = Number(root.querySelector('#ouM').value); outF.srv = root.querySelector('#ouS').value; outF.cover = root.querySelector('#ouCover').checked; outF.img = root.querySelector('#ouImg').checked; };
      ['#ouY', '#ouM', '#ouS'].forEach(function (s) { root.querySelector(s).addEventListener('change', function () { f(); history.replaceState(null, '', '#acnt/output'); U.render(); }); });
      ['#ouCover', '#ouImg'].forEach(function (s) { root.querySelector(s).addEventListener('change', f); });
      if (U.param('t') === '2') root.querySelector('.out-ck[value=pumui]').checked = true;
    }
  });
  function monthTx() {
    var k = outF.y + '-' + C.pad(outF.m);
    return st().bookTx.filter(function (t) { return t.date.slice(0, 7) === k && (!outF.srv || t.srv === outF.srv); });
  }
  function yearTxUntil() {
    var to = U.monthEnd(outF.y + '-' + C.pad(outF.m));
    return st().bookTx.filter(function (t) { return t.date >= outF.y + '-01-01' && t.date <= to && (!outF.srv || t.srv === outF.srv); });
  }
  function head(t) {
    var c = st().company;
    return '<div class="c"><h1>' + t + '</h1><div>' + esc(c.name) + (outF.srv ? ' · ' + esc(outF.srv) : '') + ' · ' + outF.y + '년 ' + outF.m + '월</div></div>';
  }
  function budgetByMok(y, srv) {
    var out = {};
    Object.keys(st().budgets).forEach(function (key) {
      var p = key.split('|'); if (Number(p[0]) !== y || (srv && p[1] !== srv)) return;
      var rows = (st().budgets[key] || {}).rows || {};
      Object.keys(rows).forEach(function (sc) {
        var i = C.semokInfo(sc); if (!i) return;
        rows[sc].forEach(function (r) { out[i.mok] = (out[i.mok] || 0) + budgetRowTotal(r); });
      });
    });
    return out;
  }
  function budgetRowTotal(r) { return num(r.unit) && (num(r.qty) || num(r.months)) ? num(r.unit) * (num(r.qty) || 1) * (num(r.months) || 1) : num(r.total); }
  function settleHtml(kind) {
    var b = budgetByMok(outF.y, outF.srv);
    var cum = C.settlement(kind, b, C.sumBySemok(yearTxUntil()));
    var mon = C.settlement(kind, b, C.sumBySemok(monthTx()));
    var h = head(kind === 'in' ? '세 입 결 산 서' : '세 출 결 산 서') + '<table><thead><tr><th>과목</th><th>예산액</th><th>당월</th><th>누계</th><th>' + (kind === 'in' ? '미수입액' : '잔액') + '</th><th>비율</th></tr></thead><tbody>';
    cum.rows.forEach(function (r, i) {
      if (r.level === 'mok' && !r.budget && !r.actual) return;
      if (r.level !== 'mok' && !r.budget && !r.actual) return;
      h += '<tr class="lv-' + r.level + '"><td>' + esc(r.name) + '</td><td class="r">' + won(r.budget) + '</td><td class="r">' + won(mon.rows[i].actual) + '</td><td class="r">' + won(r.actual) + '</td><td class="r">' + won(r.diff) + '</td><td class="r">' + (r.rate == null ? '-' : r.rate + '%') + '</td></tr>';
    });
    h += '<tr class="b"><td class="c">합계</td><td class="r">' + won(cum.totals.budget) + '</td><td class="r">' + won(mon.totals.actual) + '</td><td class="r">' + won(cum.totals.actual) + '</td><td class="r">' + won(cum.totals.diff) + '</td><td></td></tr></tbody></table>';
    return h;
  }
  function cashHtml() {
    var k = outF.y + '-' + C.pad(outF.m), from = k + '-01', to = U.monthEnd(k);
    var list = st().bookTx.filter(function (t) { return !outF.srv || t.srv === outF.srv; });
    var open = outF.srv ? 0 : st().bankbooks.reduce(function (s, b) { return s + num(b.openingBalance); }, 0);
    var cb = C.cashbook(list, open, from, to);
    var h = head('현 금 출 납 부') + '<table><thead><tr><th>일자</th><th>과목(세목)</th><th>적요</th><th>수입</th><th>지출</th><th>잔액</th></tr></thead><tbody><tr><td>' + from + '</td><td></td><td>전월이월</td><td></td><td></td><td class="r">' + won(cb.opening) + '</td></tr>';
    cb.rows.forEach(function (r) { h += '<tr><td>' + r.tx.date + '</td><td>' + esc(U.semokName(r.tx.semok)) + '</td><td>' + esc(r.tx.desc) + '</td><td class="r">' + (r.income ? won(r.income) : '') + '</td><td class="r">' + (r.expense ? won(r.expense) : '') + '</td><td class="r">' + won(r.balance) + '</td></tr>'; });
    var cumIn = 0, cumOut = 0; yearTxUntil().forEach(function (t) { if (t.kind === 'in') cumIn += num(t.amount); else cumOut += num(t.amount); });
    h += '<tr class="b"><td colspan="3" class="c">월 계</td><td class="r">' + won(cb.income) + '</td><td class="r">' + won(cb.expense) + '</td><td class="r">' + won(cb.closing) + '</td></tr>' +
      '<tr class="b"><td colspan="3" class="c">누 계</td><td class="r">' + won(cumIn) + '</td><td class="r">' + won(cumOut) + '</td><td></td></tr></tbody></table>';
    return h;
  }
  function ledgerHtml() {
    var mt = monthTx(), cum = C.sumBySemok(yearTxUntil()), b = budgetByMok(outF.y, outF.srv);
    var codes = {}; mt.forEach(function (t) { if (t.semok) codes[t.semok] = 1; });
    var h = head('총 계 정 원 장');
    Object.keys(codes).sort().forEach(function (code) {
      var i = C.semokInfo(code), sum = 0;
      h += '<h3 style="margin:14px 0 4px">' + (i.kind === 'in' ? '[세입] ' : '[세출] ') + esc(i.gwanName + ' > ' + i.hangName + ' > ' + i.mokName + ' > ' + i.name) + '</h3>' +
        '<table><thead><tr><th>일자</th><th>적요</th><th>금액</th><th>월계</th></tr></thead><tbody>';
      C.sortTx(mt.filter(function (t) { return t.semok === code; })).forEach(function (t) { sum += num(t.amount); h += '<tr><td>' + t.date + '</td><td>' + esc(t.desc) + '</td><td class="r">' + won(t.amount) + '</td><td class="r">' + won(sum) + '</td></tr>'; });
      h += '<tr class="b"><td colspan="2">월계 / 누계 / 예산(목)</td><td class="r">' + won(sum) + '</td><td class="r">' + won(cum[code]) + ' / ' + won(b[i.mok] || 0) + '</td></tr></tbody></table>';
    });
    if (!Object.keys(codes).length) h += '<p>이 달 거래가 없습니다.</p>';
    return h;
  }
  function voucherHtml(t, ret, receiptImg) {
    var i = C.semokInfo(t.semok) || {}, c = st().company, kindT = t.kind === 'in' ? '수입' : '지출';
    var title = kindT + (ret ? ' 반 납 ' : ' ') + '결 의 서';
    return '<div class="pb">' + U.signBox(['담당', '사무국장', '시설장']) + '<h1>' + title.split('').join(' ').replace(/\s+/g, ' ') + '</h1>' +
      '<table><tr><th>기관명</th><td>' + esc(c.name) + '</td><th>회계연도</th><td>' + t.date.slice(0, 4) + '년</td></tr>' +
      '<tr><th>발의일자</th><td>' + t.date + '</td><th>' + kindT + '일자</th><td>' + t.date + '</td></tr>' +
      '<tr><th>관</th><td>' + esc(i.gwanName) + '</td><th>항</th><td>' + esc(i.hangName) + '</td></tr>' +
      '<tr><th>목</th><td>' + esc(i.mokName) + '</td><th>세목</th><td>' + esc(i.name) + '</td></tr>' +
      '<tr><th>금액</th><td colspan="3" class="b">금 ' + won(Math.abs(num(t.amount))) + ' 원정 (₩' + won(Math.abs(num(t.amount))) + ')</td></tr>' +
      '<tr><th>적요</th><td colspan="3">' + esc(t.desc) + '</td></tr>' +
      '<tr><th>' + (t.kind === 'in' ? '납부자' : '채주') + '</th><td>' + esc(recipName(t.recipientId) || '') + '</td><th>자금원천/서비스</th><td>' + esc(t.fund || '') + ' / ' + esc(t.srv || '') + '</td></tr>' +
      '<tr><th>계좌</th><td colspan="3">' + esc(bb(t.bankbookId).alias || '현금') + '</td></tr></table>' +
      '<p class="c" style="margin-top:18px">위와 같이 ' + kindT + (ret ? '반납' : '') + '을 결의합니다.</p>' +
      '<table style="margin-top:14px"><tr><th style="width:20%">' + (t.kind === 'in' ? '수입원' : '지출원') + '</th><td>' + esc(t.kind === 'in' ? c.incomeOfficer : c.expenseOfficer) + ' (인)</td></tr></table>' +
      (receiptImg ? '<div style="margin-top:10px;text-align:center"><img src="' + receiptImg + '" style="max-width:100%;max-height:420px"></div>' : '') + '</div>';
  }
  function pumuiHtml(t) {
    var i = C.semokInfo(t.semok) || {}, c = st().company;
    return '<div class="pb">' + U.signBox(['담당', '사무국장', '시설장']) + '<h1>품 의 서</h1><table>' +
      '<tr><th>기관명</th><td>' + esc(c.name) + '</td><th>품의일자</th><td>' + t.date + '</td></tr>' +
      '<tr><th>예산과목</th><td colspan="3">' + esc([i.gwanName, i.hangName, i.mokName, i.name].join(' > ')) + '</td></tr>' +
      '<tr><th>건명</th><td colspan="3">' + esc(t.desc) + '</td></tr>' +
      '<tr><th>금액</th><td colspan="3" class="b">금 ' + won(t.amount) + ' 원정</td></tr>' +
      '<tr><th style="height:160px">내용</th><td colspan="3">위 건에 대하여 아래와 같이 집행하고자 하오니 재가하여 주시기 바랍니다.<br><br>' + esc(t.desc) + '</td></tr></table></div>';
  }
  function cover(t) {
    var c = st().company;
    return outF.cover ? '<div class="pb cover"><h1>' + t + '</h1><h2>' + outF.y + '년 ' + outF.m + '월</h2><h2 style="margin-top:200px">' + esc(c.name) + '</h2></div>' : '';
  }
  async function printSelected(list) {
    var mt = C.sortTx(monthTx()), body = '', imgs = outF.img ? await RDB.all() : {};
    if (list.indexOf('settleIn') >= 0) body += cover('세입결산서') + '<div class="pb">' + settleHtml('in') + '</div>';
    if (list.indexOf('settleOut') >= 0) body += cover('세출결산서') + '<div class="pb">' + settleHtml('out') + '</div>';
    if (list.indexOf('cash') >= 0) body += cover('현금출납부') + '<div class="pb">' + cashHtml() + '</div>';
    if (list.indexOf('ledger') >= 0) body += cover('총계정원장') + '<div class="pb">' + ledgerHtml() + '</div>';
    var vs = [['vIn', 'in', false], ['vInRet', 'in', true], ['vOut', 'out', false], ['vOutRet', 'out', true]];
    vs.forEach(function (v) {
      if (list.indexOf(v[0]) < 0) return;
      mt.filter(function (t) { return t.kind === v[1] && (num(t.amount) < 0) === v[2]; }).forEach(function (t) { body += voucherHtml(t, v[2], v[1] === 'out' ? imgs[t.id] : null); });
    });
    if (list.indexOf('pumui') >= 0) mt.filter(function (t) { return t.kind === 'out' && num(t.amount) > 0; }).forEach(function (t) { body += pumuiHtml(t); });
    if (!body) { U.toast('출력할 장부를 체크해 주세요.'); return; }
    U.printWin('장부 출력 ' + outF.y + '-' + outF.m, body);
  }
  U.act('out-all', function () { var cks = document.querySelectorAll('.out-ck'); var all = Array.prototype.every.call(cks, function (c) { return c.checked; }); cks.forEach(function (c) { c.checked = !all; }); });
  U.act('out-print', function () { printSelected(checked('out-ck')); });
  U.act('out-p1', function () { printSelected(['settleIn', 'settleOut', 'cash', 'ledger', 'vIn', 'vInRet', 'vOut', 'vOutRet']); });
  U.act('out-p2', function () { printSelected(['pumui']); });
  U.act('out-rcpt', async function () {
    var imgs = await RDB.all(), body = '';
    C.sortTx(monthTx()).forEach(function (t) { if (imgs[t.id]) body += '<div class="pb"><p>' + t.date + ' · ' + esc(t.desc) + ' · ' + won(t.amount) + '원</p><img src="' + imgs[t.id] + '" style="max-width:100%;max-height:900px"></div>'; });
    if (!body) { U.toast('이 달에 붙인 영수증 사진이 없습니다.'); return; }
    U.printWin('영수증', body);
  });
  U.act('out-vout-r', async function () { var imgs = await RDB.all(); var b = ''; C.sortTx(monthTx()).filter(function (t) { return t.kind === 'out'; }).forEach(function (t) { b += voucherHtml(t, num(t.amount) < 0, imgs[t.id]); }); if (b) U.printWin('지출결의서', b); else U.toast('지출이 없습니다.'); });
  U.act('out-pv-r', async function () { var imgs = await RDB.all(); var b = ''; C.sortTx(monthTx()).filter(function (t) { return t.kind === 'out' && num(t.amount) > 0; }).forEach(function (t) { b += pumuiHtml(t) + voucherHtml(t, false, imgs[t.id]); }); if (b) U.printWin('품의서·지출결의서', b); else U.toast('지출이 없습니다.'); });
  U.act('out-rc-close', function () { var k = outF.y + '-' + C.pad(outF.m); st().receiptsClosed[k] = st().receiptsClosed[k] ? '' : U.today(); U.commit(); });
  U.act('out-cash-x', function () {
    var k = outF.y + '-' + C.pad(outF.m);
    var cb = C.cashbook(st().bookTx.filter(function (t) { return !outF.srv || t.srv === outF.srv; }), outF.srv ? 0 : st().bankbooks.reduce(function (s, b) { return s + num(b.openingBalance); }, 0), k + '-01', U.monthEnd(k));
    var rows = [['일자', '세목', '적요', '수입', '지출', '잔액'], ['', '', '전월이월', '', '', cb.opening]];
    cb.rows.forEach(function (r) { rows.push([r.tx.date, U.semokName(r.tx.semok), r.tx.desc, r.income || '', r.expense || '', r.balance]); });
    rows.push(['', '', '월계', cb.income, cb.expense, cb.closing]);
    U.csv('현금출납부_' + k + '.csv', rows);
  });
  U.act('out-ledger-x', function () {
    var rows = [['세목코드', '관', '항', '목', '세목', '일자', '적요', '금액']];
    C.sortTx(monthTx()).forEach(function (t) { var i = C.semokInfo(t.semok) || {}; rows.push([t.semok, i.gwanName, i.hangName, i.mokName, i.name || U.semokName(''), t.date, t.desc, t.amount]); });
    U.csv('총계정원장_' + outF.y + '-' + C.pad(outF.m) + '.csv', rows);
  });

  // =====================================================
  // 합계시산표 / 연별시산표
  // =====================================================
  var tF = { y: new Date().getFullYear(), m1: 1, m2: new Date().getMonth() + 1, srv: '', fund: '' };
  function tFilter(list) { return list.filter(function (t) { return (!tF.srv || t.srv === tF.srv) && (!tF.fund || t.fund === tF.fund); }); }
  U.page('acnt/trialTotals', {
    title: '합계시산표',
    render: function () {
      var from = tF.y + '-' + C.pad(tF.m1) + '-01', to = U.monthEnd(tF.y + '-' + C.pad(tF.m2));
      var list = tFilter(st().bookTx);
      var amt = C.sumBySemok(list, from, to), cum = C.sumBySemok(list, tF.y + '-01-01', to);
      var ins = C.semoks('in').filter(function (s) { return amt[s.code] || cum[s.code]; });
      var outs = C.semoks('out').filter(function (s) { return amt[s.code] || cum[s.code]; });
      if (amt['0in'] || cum['0in']) ins.push({ code: '0in', name: '수입미정' });
      if (amt['0out'] || cum['0out']) outs.push({ code: '0out', name: '지출미정' });
      var n = Math.max(ins.length, outs.length), T = { ic: 0, ia: 0, oa: 0, oc: 0 };
      var h = U.title('합계시산표') + '<div class="srch"><select id="tY">' + U.yearOpts(tF.y) + '</select><select id="tM1">' + U.monthOpts(tF.m1) + '</select> ~ <select id="tM2">' + U.monthOpts(tF.m2) + '</select>' +
        '<select id="tS">' + U.opts(C.SERVICES, tF.srv, '서비스전체') + '</select><select id="tF">' + U.opts(C.FUNDS, tF.fund, '자금원천전체') + '</select><button class="btn btn-default" data-act="t-search">검색</button><span class="grow"></span><button class="btn btn-default" data-act="t-x">엑셀 다운로드</button></div>' +
        '<table class="grid"><thead><tr><th>수입누계</th><th>수입금액</th><th>세목명</th><th>지출금액</th><th>지출누계</th></tr></thead><tbody>';
      for (var i = 0; i < n; i++) {
        var a = ins[i], b = outs[i];
        if (a) { T.ic += num(cum[a.code]); T.ia += num(amt[a.code]); }
        if (b) { T.oa += num(amt[b.code]); T.oc += num(cum[b.code]); }
        h += '<tr><td class="r">' + (a ? won(cum[a.code]) : '') + '</td><td class="r in">' + (a ? won(amt[a.code]) : '') + '</td><td class="c">' + (a ? esc(a.name) : '') + (a && b ? ' / ' : '') + (b ? esc(b.name) : '') + '</td><td class="r out">' + (b ? won(amt[b.code]) : '') + '</td><td class="r">' + (b ? won(cum[b.code]) : '') + '</td></tr>';
      }
      h += '<tr class="total"><td class="r">' + won(T.ic) + '</td><td class="r">' + won(T.ia) + '</td><td class="c">합 계</td><td class="r">' + won(T.oa) + '</td><td class="r">' + won(T.oc) + '</td></tr></tbody></table>' +
        '<p class="hint">ⓘ 누계는 1월부터 검색기간까지 · 기본은 검색기간</p>';
      PAGE_T = { ins: ins, outs: outs, amt: amt, cum: cum };
      return U.withSide('회계', h);
    },
    after: function (root) { bindT(root); }
  });
  var PAGE_T = null;
  function bindT(root) {
    U.act('t-search', function () {
      tF.y = Number(root.querySelector('#tY').value); tF.srv = root.querySelector('#tS').value; tF.fund = root.querySelector('#tF').value;
      if (root.querySelector('#tM1')) { tF.m1 = Number(root.querySelector('#tM1').value); tF.m2 = Number(root.querySelector('#tM2').value); }
      U.render();
    });
  }
  U.act('t-x', function () {
    var rows = [['구분', '세목', '금액', '누계']];
    PAGE_T.ins.forEach(function (s) { rows.push(['수입', s.name, PAGE_T.amt[s.code] || 0, PAGE_T.cum[s.code] || 0]); });
    PAGE_T.outs.forEach(function (s) { rows.push(['지출', s.name, PAGE_T.amt[s.code] || 0, PAGE_T.cum[s.code] || 0]); });
    U.csv('합계시산표_' + tF.y + '.csv', rows);
  });
  var YT = null;
  U.page('acnt/trialYear', {
    title: '연별시산표',
    render: function () {
      var data = C.monthlyBySemok(tFilter(st().bookTx), tF.y);
      var h = U.title('연별시산표') + '<div class="srch"><select id="tY">' + U.yearOpts(tF.y) + '</select><select id="tS">' + U.opts(C.SERVICES, tF.srv, '서비스전체') + '</select><select id="tF">' + U.opts(C.FUNDS, tF.fund, '자금원천전체') + '</select>' +
        '<button class="btn btn-default" data-act="t-search">검색</button><span class="grow"></span><button class="btn btn-default" data-act="ty-x">엑셀 다운로드</button></div>' +
        '<div class="scroll-x"><table class="grid small"><thead><tr><th>구분</th><th>세목</th><th>총액</th>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return '<th>' + m + '월</th>'; }).join('') + '</tr></thead><tbody>';
      var rows = [];
      ['in', 'out'].forEach(function (k) {
        var list = C.semoks(k).map(function (s) { return [s.code, s.name]; }).concat([['0' + k, k === 'in' ? '수입미정' : '지출미정']]);
        var tot = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        list.forEach(function (s) {
          var v = data[s[0]]; if (!v) return;
          var sum = v.reduce(function (a, b) { return a + b; }, 0);
          v.forEach(function (x, i) { tot[i] += x; });
          rows.push([k === 'in' ? '수입' : '지출', s[1], sum].concat(v));
          h += '<tr><td class="c ' + k + '">' + (k === 'in' ? '수입' : '지출') + '</td><td>' + esc(s[1]) + '</td><td class="r b">' + won(sum) + '</td>' + v.map(function (x) { return '<td class="r">' + (x ? won(x) : '') + '</td>'; }).join('') + '</tr>';
        });
        h += '<tr class="total"><td class="c">' + (k === 'in' ? '수입' : '지출') + '</td><td>합계</td><td class="r">' + won(tot.reduce(function (a, b) { return a + b; }, 0)) + '</td>' + tot.map(function (x) { return '<td class="r">' + won(x) + '</td>'; }).join('') + '</tr>';
      });
      YT = rows;
      return U.withSide('회계', h + '</tbody></table></div>');
    },
    after: function (root) { bindT(root); }
  });
  U.act('ty-x', function () { U.csv('연별시산표_' + tF.y + '.csv', [['구분', '세목', '총액', '1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월']].concat(YT)); });

  // =====================================================
  // 예산관리
  // =====================================================
  U.page('acnt/budget', {
    title: '예산관리',
    render: function () {
      var cur = new Date().getFullYear();
      var years = {}; years[cur] = 1; years[cur + 1] = 1;
      Object.keys(st().budgets).forEach(function (k) { years[k.split('|')[0]] = 1; });
      var h = U.title('예산관리(시설)') + '<div class="panel"><div class="panel-h">예산작성 현황</div><table class="grid"><thead><tr><th>년도</th>' + C.SERVICES.map(function (s) { return '<th>' + s + '</th>'; }).join('') + '</tr></thead><tbody>';
      Object.keys(years).sort().reverse().forEach(function (y) {
        h += '<tr><td class="c">' + y + '</td>' + C.SERVICES.map(function (s) {
          var b = st().budgets[y + '|' + s];
          return '<td class="c"><a class="btn btn-xs" href="#acnt/budgetView?k=' + encodeURIComponent(y + '|' + s) + '">' + (b ? '예산보기' + (b.status === '마감' ? '<br><small>(마감)</small>' : '') : '작성') + '</a></td>';
        }).join('') + '</tr>';
      });
      return U.withSide('회계', h + '</tbody></table></div><p class="hint">회계연도 시작 5일 전까지 정보시스템에 예산을 제출해야 합니다. 세목별로 "단가 × 인원(회) × 기간"을 넣으면 합계가 자동으로 계산됩니다.</p>');
    }
  });
  var STAFF_ROWS = { '501010101': ['사회복지사', '요양보호사', '요양보호사(60시간미만)', '물리치료사', '작업치료사', '간호사', '간호조무사'], '501010102': ['대표자', '시설장', '사무국장', '사무원', '운전원', '조리원', '위생원', '관리인', '영양사'] };
  U.page('acnt/budgetView', {
    title: '예산작성',
    render: function () {
      var key = U.param('k'); var p = key.split('|'), y = p[0], srv = p[1];
      var b = st().budgets[key] || { status: '작성중', rows: {} };
      var ro = b.status === '마감' ? ' disabled' : '';
      var T = { inFund: {}, outFund: {}, laborIn: 0, laborOut: 0, in: 0, out: 0 };
      C.FUNDS.forEach(function (f) { T.inFund[f] = 0; T.outFund[f] = 0; });
      Object.keys(b.rows).forEach(function (sc) {
        var i = C.semokInfo(sc); if (!i) return;
        b.rows[sc].forEach(function (r) {
          var v = budgetRowTotal(r), f = r.fund || '수익사업';
          if (i.kind === 'in') { T.in += v; T.inFund[f] = (T.inFund[f] || 0) + v; if (/인건비비율 반영/.test(i.name)) T.laborIn += v; }
          else { T.out += v; T.outFund[f] = (T.outFund[f] || 0) + v; if (/^50101(01|02|05|06)0[12]$/.test(sc) && /직접비/.test(i.name)) T.laborOut += v; }
        });
      });
      var ratio = num((st().laborRatio || {})[srv]);
      var rec = Math.round(T.laborIn * ratio / 100);
      var box = function (cls, label, a, bv) { return '<table class="mini ' + cls + '"><tr><th>' + label + '세입</th><td class="r">' + won(a) + ' 원</td></tr><tr><th>' + label + '세출</th><td class="r">' + won(bv) + ' 원</td></tr><tr><th class="bal">잔액</th><td class="r">' + won(a - bv) + ' 원</td></tr></table>'; };
      var h = U.title('예산작성') + '<div class="bar"><b>' + y + '년 ' + esc(srv) + ' 자료</b><span class="tag">상태 : ' + esc(b.status) + '</span><span class="grow"></span>' +
        '<button class="btn btn-default" data-act="bg-status" data-k="' + esc(key) + '">' + (b.status === '마감' ? '마감 취소' : '예산 마감') + '</button>' +
        '<button class="btn btn-default" data-act="bg-copy" data-k="' + esc(key) + '"' + ro + '>작년 결산으로 채우기</button><button class="btn btn-success" data-act="bg-x" data-k="' + esc(key) + '">엑셀다운로드</button><a class="btn btn-default" href="#acnt/budget">목록</a></div>' +
        '<div class="boxes">' + box('f1', '수익사업', T.inFund['수익사업'], T.outFund['수익사업']) + box('f2', '보조금', T.inFund['보조금'], T.outFund['보조금']) + box('f3', '후원금', T.inFund['후원금'], T.outFund['후원금']) + box('f4', '전체', T.in, T.out) +
        '<table class="mini f5"><tr><th>인건비세입</th><td class="r">' + won(T.laborIn) + ' 원</td></tr><tr><th>인건비세출</th><td class="r">' + won(T.laborOut) + ' 원</td></tr><tr><th>권고비율</th><td class="r"><input class="w60 r" id="bgRatio" value="' + (ratio || '') + '"> %</td></tr><tr><th>권고총액</th><td class="r">' + won(rec) + ' 원</td></tr><tr><th class="warn">과부족</th><td class="r">' + won(T.laborOut - rec) + ' 원</td></tr></table></div>';
      ['in', 'out'].forEach(function (kind) {
        h += '<table class="grid budget"><thead><tr><th colspan="10" class="sec-h">' + (kind === 'in' ? '세입' : '세출') + '</th></tr><tr><th>목코드</th><th>목</th><th>세목</th><th>세부항목</th><th>합계</th><th>단가</th><th>인원(회)</th><th>기간</th><th>자금원천</th><th>예산액</th></tr></thead><tbody>';
        var byMok = {};
        C.semoks(kind).forEach(function (s) { (byMok[s.mok] = byMok[s.mok] || []).push(s); });
        Object.keys(byMok).forEach(function (mok) {
          var list = byMok[mok], mokTotal = 0, lines = [];
          list.forEach(function (s) {
            var rows = b.rows[s.code] || [];
            if (!rows.length && STAFF_ROWS[s.code] && srv) rows = STAFF_ROWS[s.code].map(function (n) { return { item: n }; });
            if (!rows.length) rows = [{ item: '' }];
            rows.forEach(function (r, idx) { mokTotal += budgetRowTotal(r); lines.push({ s: s, r: r, idx: idx, first: idx === 0, n: rows.length }); });
          });
          lines.forEach(function (L, li) {
            var r = L.r, auto = num(r.unit) && (num(r.qty) || num(r.months));
            h += '<tr data-sc="' + L.s.code + '" data-i="' + L.idx + '">' +
              (li === 0 ? '<td class="c" rowspan="' + lines.length + '">' + mok + '</td><td class="c" rowspan="' + lines.length + '">' + esc(L.s.mokName) + '</td>' : '') +
              (L.first ? '<td class="c" rowspan="' + L.n + '">' + esc(L.s.name) + '<br><button class="btn btn-xs" data-act="bg-addrow" data-k="' + esc(key) + '" data-sc="' + L.s.code + '"' + ro + '>+ 줄</button></td>' : '') +
              '<td><input class="bg-in" data-f="item" value="' + esc(r.item || '') + '"' + ro + '></td>' +
              '<td class="r"><input class="bg-in money w110" data-f="total" value="' + (budgetRowTotal(r) ? won(budgetRowTotal(r)) : '') + '"' + (auto ? ' readonly' : '') + ro + '> 원</td>' +
              '<td class="r"><input class="bg-in money w90" data-f="unit" value="' + (num(r.unit) ? won(r.unit) : '') + '"' + ro + '> 원</td>' +
              '<td class="r"><input class="bg-in money w50" data-f="qty" value="' + (num(r.qty) || '') + '"' + ro + '> 명</td>' +
              '<td class="r"><input class="bg-in money w50" data-f="months" value="' + (num(r.months) || '') + '"' + ro + '> 개월</td>' +
              '<td><select class="bg-in" data-f="fund"' + ro + '>' + U.opts(C.FUNDS, r.fund || '수익사업') + '</select></td>' +
              (li === 0 ? '<td class="r b" rowspan="' + lines.length + '">' + won(mokTotal) + '원</td>' : '') + '</tr>';
          });
        });
        h += '</tbody></table>';
      });
      return U.withSide('회계', h);
    },
    after: function (root) {
      var key = U.param('k');
      root.querySelectorAll('.bg-in').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var tr = inp.closest('tr'), sc = tr.dataset.sc, i = Number(tr.dataset.i);
          var b = st().budgets[key] || (st().budgets[key] = { status: '작성중', rows: {} });
          if (!b.rows[sc]) {
            b.rows[sc] = STAFF_ROWS[sc] && key.split('|')[1] ? STAFF_ROWS[sc].map(function (n) { return { item: n }; }) : [{ item: '' }];
          }
          var r = b.rows[sc][i] || (b.rows[sc][i] = {});
          r[inp.dataset.f] = inp.dataset.f === 'item' || inp.dataset.f === 'fund' ? inp.value : num(inp.value);
          U.commit();
        });
      });
      var ratio = root.querySelector('#bgRatio');
      if (ratio) ratio.addEventListener('change', function () { st().laborRatio = st().laborRatio || {}; st().laborRatio[key.split('|')[1]] = num(ratio.value); U.commit('권고비율을 저장했습니다.'); });
    }
  });
  U.act('bg-addrow', function (el) {
    var key = el.dataset.k, sc = el.dataset.sc;
    var b = st().budgets[key] || (st().budgets[key] = { status: '작성중', rows: {} });
    if (!b.rows[sc]) b.rows[sc] = STAFF_ROWS[sc] && key.split('|')[1] ? STAFF_ROWS[sc].map(function (n) { return { item: n }; }) : [{ item: '' }];
    b.rows[sc].push({ item: '' }); U.commit();
  });
  U.act('bg-status', function (el) {
    var b = st().budgets[el.dataset.k] || (st().budgets[el.dataset.k] = { status: '작성중', rows: {} });
    b.status = b.status === '마감' ? '작성중' : '마감'; U.commit(b.status === '마감' ? '예산을 마감했습니다.' : '마감을 취소했습니다.');
  });
  U.act('bg-copy', function (el) {
    var p = el.dataset.k.split('|'), y = Number(p[0]) - 1;
    var sums = C.sumBySemok(st().bookTx.filter(function (t) { return t.srv === p[1]; }), y + '-01-01', y + '-12-31');
    if (!Object.keys(sums).length) { U.toast(y + '년 ' + p[1] + ' 거래가 없습니다.'); return; }
    if (!confirm(y + '년 결산액으로 예산을 채울까요? (입력한 예산은 덮어씁니다)')) return;
    var rows = {};
    Object.keys(sums).forEach(function (sc) { if (sc.charAt(0) !== '0') rows[sc] = [{ item: '작년 결산', total: sums[sc], fund: '수익사업' }]; });
    st().budgets[el.dataset.k] = { status: '작성중', rows: rows }; U.commit('채웠습니다.');
  });
  U.act('bg-x', function (el) {
    var b = st().budgets[el.dataset.k] || { rows: {} };
    var rows = [['구분', '목코드', '목', '세목', '세부항목', '단가', '인원(회)', '기간', '합계', '자금원천']];
    Object.keys(b.rows).sort().forEach(function (sc) {
      var i = C.semokInfo(sc);
      b.rows[sc].forEach(function (r) { if (budgetRowTotal(r)) rows.push([i.kind === 'in' ? '세입' : '세출', i.mok, i.mokName, i.name, r.item, r.unit || '', r.qty || '', r.months || '', budgetRowTotal(r), r.fund]); });
    });
    U.csv('예산_' + el.dataset.k.replace('|', '_') + '.csv', rows);
  });


  // =====================================================
  // 세목 추천·비교
  //  - 세목이 정해진 거래로 배워서 미정 거래에 "추천 세목"(t.guess)을 붙인다. 진짜 세목(t.semok)은 건드리지 않는다.
  //  - 나중에 실버원에서 세목이 정해져 다시 가져오면, 추천과 실제를 비교한다.
  // =====================================================
  var guessF = { show: 'diff' };
  function runGuess() {
    var s = st(), model = C.trainGuesser(s.bookTx), n = 0, today = U.today(), pays = s.careforPay || [], used = {};
    // 0) 통장 사이 이체: 같은 날 같은 금액이 한 통장에서 나가 다른 통장으로 들어온 것
    var trIds = {};
    C.findTransfers(s.bookTx).forEach(function (p) {
      [p.out, p.in].forEach(function (t) {
        if (t.semok && t.semok.charAt(0) !== '0') return;
        trIds[t.id] = 1;
        t.guess = { semok: t.kind === 'in' ? C.SEMOK_TR_IN : C.SEMOK_TR_OUT, conf: 1, sure: true, by: 'transfer', at: today }; n++;
      });
    });
    // 이미 세목이 정해진 입금이 쓴 수납대장 줄은 빼고 맞춘다
    s.bookTx.forEach(function (t) {
      if (t.semok && t.semok.charAt(0) !== '0') return;
      if (trIds[t.id]) return;
      if (t.guess && t.guess.by === 'transfer') delete t.guess; // 짝이 없어진 옛 이체 추천
      // 1) 케어포 수납대장에 같은 금액·이름이 있으면 본인부담금 + 식재료비로 나눔
      var f = t.kind === 'in' ? C.findPay(t, pays, used) : null;
      if (f) {
        used[f.i] = 1;
        var sp = C.paySplit(f.pay);
        t.guess = { semok: sp[0].semok, split: sp.length > 1 ? sp : null, conf: 1, sure: f.named, by: 'carefor', at: today }; n++;
        return;
      }
      // 2) 아니면 지난 장부로 배운 추천
      var g = C.guessSemok(model, t); if (!g) return;
      t.guess = { semok: g.semok, conf: g.conf, sure: g.sure, at: today }; n++;
    });
    return n;
  }
  function guessText(g) {
    if (!g) return '';
    if (g.split) return g.split.map(function (x) { return U.semokName(x.semok) + ' ' + won(x.amount); }).join(' + ') + ' (케어포)';
    return U.semokName(g.semok) + (g.by === 'carefor' ? ' (케어포)' : g.by === 'transfer' ? ' (통장 사이 이체)' : '');
  }
  function sameSplit(g, actual) {
    var want = (g.split || [{ semok: g.semok }]).map(function (x) { return x.semok + (g.split ? ':' + x.amount : ''); }).sort().join('|');
    var got = actual.map(function (x) { return x.semok + (g.split ? ':' + x.amount : ''); }).sort().join('|');
    return want === got;
  }
  function guessRow(t, extra) {
    var b = st().bankbooks.find(function (x) { return x.id === t.bankbookId; }) || {};
    return '<tr><td class="c nowrap">' + t.date + '</td><td>' + esc(b.alias || '') + '</td><td class="c ' + t.kind + '">' + (t.kind === 'in' ? '수입' : '지출') + '</td><td class="r">' + won(t.amount) + '</td><td>' + esc(t.desc) + '</td>' + extra + '</tr>';
  }
  U.page('acnt/guess', {
    title: '세목 추천·비교',
    render: function () {
      var tx = st().bookTx;
      var open = tx.filter(function (t) { return !t.semok || t.semok.charAt(0) === '0'; });
      var withG = open.filter(function (t) { return t.guess; }), sure = withG.filter(function (t) { return t.guess.sure; }).length;
      var done = tx.filter(function (t) { return t.guess && t.semok && t.semok.charAt(0) !== '0'; });
      var same = done.filter(function (t) { return t.guess.semok === t.semok; });
      var h = U.title('세목 추천·비교') +
        '<p class="hint">세목이 정해진 지난 거래를 배워서, 세목이 비어 있는 거래에 <b>추천 세목</b>을 붙입니다. 추천은 장부의 세목 칸 아래에만 보이고, 결산·시산표에는 들어가지 않습니다. ' +
        '나중에 실버원에서 세목이 정해진 장부를 다시 가져오면, 추천과 실제 세목을 아래에서 비교합니다.</p>' +
        '<table class="grid sum"><tbody>' +
        '<tr><th>세목 미정 거래</th><td class="r">' + open.length + '건</td><th>추천 붙음</th><td class="r">' + withG.length + '건 (확신 높음 ' + sure + ' / 확인 필요 ' + (withG.length - sure) + ')</td></tr>' +
        '<tr><th>실버원 세목과 비교된 거래</th><td class="r">' + done.length + '건</td><th>맞힌 비율</th><td class="r">' + (done.length ? Math.round(same.length / done.length * 1000) / 10 + '% (' + same.length + '건)' : '아직 없음') + '</td></tr>' +
        (function () {
          var log = st().guessLog || [], ok = log.filter(function (x) { return x.guess && sameSplit(x.guess, x.actual); }).length;
          return '<tr><th>케어포 수납대장 자료</th><td class="r">' + (st().careforPay || []).length + '줄</td><th>나눈 입금 비교</th><td class="r">' + (log.length ? log.length + '건 중 ' + ok + '건 일치' : '아직 없음') + '</td></tr>';
        })() +
        '</tbody></table>' +
        '<p class="hint">케어포 수납대장(7-8)에 같은 금액·이름이 있는 입금은 <b>본인부담금 + 식재료비</b>로 나누는 추천이 붙습니다. 실버원과 함께 쓰는 동안에는 실제로 나누지 않고 추천만 보여 줍니다.</p>' +
        '<div class="bar"><button class="btn btn-primary" data-act="gs-run">추천 다시 계산</button> <button class="btn btn-default" data-act="gs-test">정확도 시험</button> ' +
        '<select id="gsShow">' + U.opts([['diff', '다르게 추천한 거래'], ['open', '세목 미정 거래와 추천'], ['same', '맞힌 거래']], guessF.show) + '</select></div>';
      if (guessF.test) {
        var T = guessF.test;
        h += '<h4>정확도 시험 (' + esc(T.at) + ')</h4><p class="hint">실버원이 정한 세목으로 시험했습니다. 각 달마다 그 달 이전 장부로만 배워서 그 달 세목을 맞혀 봤습니다. 실제로 쓰는 방식과 같습니다.</p>' +
          (T.pay ? '<p class="hint">케어포 수납대장으로 입금 나누기: 실버원이 나눠 둔 입금 ' + T.pay.n + '건 중 수납대장에서 찾은 것 ' + T.pay.found + '건, 금액까지 같게 나뉜 것 ' + T.pay.same + '건 (' + pct(T.pay.same, T.pay.n) + ')</p>' : '') +
          '<table class="grid sum"><tbody><tr><th>시험한 거래</th><td class="r">' + T.n + '건</td><th>맞힘</th><td class="r">' + pct(T.ok, T.n) + '</td><th>확신 높음</th><td class="r">' + T.sure + '건 중 ' + pct(T.sureOk, T.sure) + ' 맞힘</td></tr></tbody></table>' +
          '<table class="grid sum"><thead><tr><th>월</th>' + T.months.map(function (m) { return '<th>' + m.month.slice(2).replace('-', '.') + '</th>'; }).join('') + '</tr></thead><tbody><tr><th>맞힘</th>' + T.months.map(function (m) { return '<td class="r">' + pct(m.ok, m.n) + '</td>'; }).join('') + '</tr></tbody></table>' +
          '<table class="grid sum"><thead><tr><th>자주 틀린 것: 추천</th><th>실버원 세목</th><th>건수</th></tr></thead><tbody>' +
          Object.keys(T.pairs).sort(function (a, b) { return T.pairs[b] - T.pairs[a]; }).slice(0, 10).map(function (k) { var p = k.split('>'); return '<tr><td>' + esc(U.semokName(p[0])) + '</td><td>' + esc(U.semokName(p[1])) + '</td><td class="r">' + T.pairs[k] + '</td></tr>'; }).join('') + '</tbody></table>';
      }
      if (guessF.show === 'open') {
        h += '<table class="grid"><thead><tr><th>거래일자</th><th>계좌</th><th>구분</th><th>금액</th><th>적요</th><th>추천 세목</th><th>확신</th></tr></thead><tbody>';
        if (!open.length) h += '<tr><td colspan="7" class="empty">세목 미정 거래가 없습니다.</td></tr>';
        C.sortTx(open).forEach(function (t) { h += guessRow(t, '<td>' + (t.guess ? esc(U.semokName(t.guess.semok)) : '') + '</td><td class="c">' + (t.guess ? (t.guess.sure ? '높음' : '확인 필요') : '') + '</td>'); });
      } else {
        var list = guessF.show === 'same' ? same : done.filter(function (t) { return t.guess.semok !== t.semok; });
        // 어떤 세목을 어떤 세목으로 잘못 봤는지 묶음
        var pairs = {};
        list.forEach(function (t) { var k = t.guess.semok + '>' + t.semok; pairs[k] = (pairs[k] || 0) + 1; });
        if (guessF.show === 'diff' && list.length) {
          h += '<table class="grid sum"><thead><tr><th>내 추천</th><th>정해진 세목</th><th>건수</th></tr></thead><tbody>' +
            Object.keys(pairs).sort(function (a, b) { return pairs[b] - pairs[a]; }).map(function (k) { var p = k.split('>'); return '<tr><td>' + esc(U.semokName(p[0])) + '</td><td>' + esc(U.semokName(p[1])) + '</td><td class="r">' + pairs[k] + '</td></tr>'; }).join('') + '</tbody></table>';
        }
        var logL = (st().guessLog || []).filter(function (x) { return x.guess && (guessF.show === 'same') === sameSplit(x.guess, x.actual); });
        if (logL.length) {
          h += '<h4>나눠진 입금 (' + logL.length + '건)</h4><table class="grid"><thead><tr><th>거래일자</th><th>금액</th><th>적요</th><th>내 추천</th><th>실버원</th></tr></thead><tbody>' +
            logL.map(function (x) { return '<tr><td class="c">' + x.date + '</td><td class="r">' + won(x.amount) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(guessText(x.guess)) + '</td><td>' + esc(x.actual.map(function (a) { return U.semokName(a.semok) + ' ' + won(a.amount); }).join(' + ')) + '</td></tr>'; }).join('') + '</tbody></table>';
        }
        h += '<table class="grid"><thead><tr><th>거래일자</th><th>계좌</th><th>구분</th><th>금액</th><th>적요</th><th>내 추천</th><th>정해진 세목</th></tr></thead><tbody>';
        if (!list.length) h += '<tr><td colspan="7" class="empty">' + (done.length ? '해당 거래가 없습니다.' : '아직 비교할 거래가 없습니다. 실버원에서 세목이 정해지면 [실버원 자료 가져오기]로 장부를 다시 가져오세요.') + '</td></tr>';
        C.sortTx(list).forEach(function (t) { h += guessRow(t, '<td>' + esc(U.semokName(t.guess.semok)) + (t.guess.sure ? '' : ' <small>(확인 필요)</small>') + '</td><td>' + esc(U.semokName(t.semok)) + '</td>'); });
      }
      return U.withSide('회계', h + '</tbody></table>');
    },
    after: function (root) { root.querySelector('#gsShow').addEventListener('change', function (e) { guessF.show = e.target.value; U.render(); }); }
  });
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 + '%' : '-'; }
  U.act('gs-test', function () {
    U.toast('시험 중입니다. 몇 초 걸립니다.');
    setTimeout(function () {
      var y = new Date(); y.setFullYear(y.getFullYear() - 1);
      var T = C.backtestGuesser(st().bookTx, y.toISOString().slice(0, 7));
      T.pay = (st().careforPay || []).length ? C.backtestPaySplit(st().bookTx, st().careforPay) : null;
      T.at = U.today(); guessF.test = T; U.render();
    }, 50);
  });
  U.act('gs-run', function () { var n = runGuess(); U.commit('세목 미정 거래 ' + n + '건에 추천 세목을 붙였습니다.'); });

  window.Acnt = { runGuess: runGuess, budgetByMok: budgetByMok, budgetRowTotal: budgetRowTotal, isClosed: isClosed };
})();
