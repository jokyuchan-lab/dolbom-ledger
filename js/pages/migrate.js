/*
 * 실버원 자료 가져오기
 * 실버원에서 내려받은 엑셀(거래내역·직원·수급자)을 한 번에 올리면
 * 종류를 알아서 구분해 이 프로그램으로 옮긴다. 자료는 이 컴퓨터 밖으로 나가지 않는다.
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, num = C.num, st = U.st;

  var pending = []; // 읽었지만 아직 옮기지 않은 파일들 [{file, type, tb, summary}]

  function has(head, words) { return words.every(function (w) { return head.some(function (h) { return w.split('|').some(function (x) { return h.indexOf(x) >= 0; }); }); }); }

  // 파일 종류 알아내기 (머리글로)
  function detect(rows) {
    var tries = [
      ['ledger', ['거래일|일자', '수입', '지출', '세목|계정']],
      ['employee', ['이름|성명', '주민', '입사|직원유형|직급|재직']],
      ['recipient', ['이름|성명|수급자', '인정번호|등급', '본인부담|보호자']],
      ['bank', ['거래일|일자', '입금|맡기신', '출금|찾으신']]
    ];
    for (var i = 0; i < tries.length; i++) {
      var tb = C.tableToObjects(rows, tries[i][1]);
      if (tb) return { type: tries[i][0], tb: tb };
    }
    return null;
  }
  var TYPE_NAME = { ledger: '장부 거래내역', employee: '직원 리스트', recipient: '수급자 리스트', bank: '은행 거래내역', bankbook: '계좌', similarity: '유사세목' };

  // ---------- 장부 ----------
  function ledgerRows(tb) {
    return tb.rows.map(function (o) {
      var date = C.normDate(C.pick(o, ['거래일자', '거래일', '일자']));
      var inA = num(C.pick(o, ['수입', '입금'])), outA = num(C.pick(o, ['지출', '출금']));
      var kind = inA ? 'in' : 'out', amount = inA || outA;
      var semokText = C.pick(o, ['계정(세목)', '세목', '계정']);
      return {
        date: date, kind: kind, amount: kind === 'in' ? inA : outA,
        account: String(C.pick(o, ['계좌']) || '').trim(),
        desc: String(C.pick(o, ['적요', '입(출)금자정보', '내용']) || '').trim(),
        semokText: String(semokText == null ? '' : semokText).trim(),
        semok: C.semokFromText(semokText, kind),
        fund: String(C.pick(o, ['자금원천']) || '').trim(),
        srv: String(C.pick(o, ['서비스']) || '').trim(),
        recip: String(C.pick(o, ['수급자']) || '').trim(),
        ok: !!date && amount !== 0
      };
    }).filter(function (r) { return r.ok; });
  }
  function ledgerSummary(rows) {
    var acc = {}, from = '', to = '', noSemok = 0, unknown = {};
    rows.forEach(function (r) {
      acc[r.account || '(계좌 없음)'] = (acc[r.account || '(계좌 없음)'] || 0) + 1;
      if (!from || r.date < from) from = r.date; if (!to || r.date > to) to = r.date;
      if (!r.semok) { noSemok++; if (r.semokText) unknown[r.semokText] = 1; }
    });
    return { count: rows.length, from: from, to: to, accounts: acc, noSemok: noSemok, unknown: Object.keys(unknown) };
  }
  function importLedger(rows) {
    var s = st(), added = 0, dup = 0, newBooks = 0;
    var keyOf = function (t, alias) { return t.date + '|' + alias + '|' + t.kind + '|' + num(t.amount) + '|' + (t.desc || ''); };
    var existing = {}, rowsOf = {}, filled = 0, addedRows = [], range = {};
    s.bookTx.forEach(function (t) { var b = s.bankbooks.find(function (x) { return x.id === t.bankbookId; }), k = keyOf(t, b ? b.alias : ''); existing[k] = (existing[k] || 0) + 1; (rowsOf[k] = rowsOf[k] || []).push(t); });
    var seenInFile = {};
    // 날짜순·파일 순서 유지
    rows.forEach(function (r, i) { r._i = i; });
    rows.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i; }).forEach(function (r) {
      var alias = r.account || '실버원 계좌';
      var bb = s.bankbooks.find(function (b) { return b.alias === alias || b.number === alias; });
      if (!bb) {
        bb = { id: S.uid('bb'), alias: alias, bank: '', number: '', holder: s.company.name, type: '법인계좌', fund: r.fund || '수익사업', srv: r.srv || '', status: '정상', openingDate: r.date.slice(0, 8) + '01', openingBalance: 0, fromSilverone: true };
        s.bankbooks.push(bb); newBooks++;
      }
      if (bb.fromSilverone && r.date < bb.openingDate) bb.openingDate = r.date.slice(0, 8) + '01';
      var k = keyOf(r, bb.alias);
      seenInFile[k] = (seenInFile[k] || 0) + 1;
      var rg = range[bb.id] || (range[bb.id] = { from: r.date, to: r.date });
      if (r.date < rg.from) rg.from = r.date; if (r.date > rg.to) rg.to = r.date;
      if ((existing[k] || 0) >= seenInFile[k]) { // 같은 거래가 이미 있음
        dup++;
        // 실버원에서 나중에 세목을 정했으면 비어 있던 세목만 채운다 (추천했던 세목은 guess에 그대로 남아 비교에 쓰임)
        var cur = rowsOf[k][seenInFile[k] - 1];
        if (cur && r.semok && (!cur.semok || cur.semok.charAt(0) === '0')) { cur.semok = r.semok; cur.semokFrom = 'silverone'; cur.semokAt = new Date().toISOString().slice(0, 10); filled++; }
        return;
      }
      var rc = r.recip ? s.recipients.find(function (x) { return x.name === r.recip; })
        : r.kind === 'in' ? s.recipients.find(function (x) { return x.name && x.name.length >= 2 && (r.desc || '').indexOf(x.name) >= 0; }) : null;
      addedRows.push(S.addBookTx({ date: r.date, kind: r.kind, amount: r.amount, desc: r.desc, bankbookId: bb.id, fund: C.FUNDS.indexOf(r.fund) >= 0 ? r.fund : (bb.fund || '수익사업'), srv: C.SERVICES.indexOf(r.srv) >= 0 ? r.srv : (bb.srv || ''), semok: r.semok, recipientId: rc ? rc.id : '', source: 'silverone' }));
      added++;
    });
    var replaced = replaceSplitRows(existing, rowsOf, seenInFile, addedRows, range);
    var learned = learnSimilarity();
    if (window.Acnt && window.Acnt.runGuess) window.Acnt.runGuess(); // 새로 배운 것으로 미정 거래 추천을 다시 붙임
    return { added: added, dup: dup, newBooks: newBooks, learned: learned, filled: filled, replaced: replaced };
  }

  // 실버원에서 한 줄을 둘(예: 본인부담금 + 식재료비)로 나눴으면, 앱에 남은 원래 줄은 지우고
  // 그 줄에 붙어 있던 추천과 실버원 결과를 guessLog에 남겨 비교한다. 세목 없는 실버원 줄만 대상.
  function replaceSplitRows(existing, rowsOf, seenInFile, addedRows, range) {
    var s = st(), gone = [], n = 0;
    Object.keys(rowsOf).forEach(function (k) {
      var extra = rowsOf[k].length - (seenInFile[k] || 0); if (extra <= 0) return;
      rowsOf[k].slice(seenInFile[k] || 0).forEach(function (t) {
        var rg = range[t.bankbookId];
        if (t.source !== 'silverone' || (t.semok && t.semok.charAt(0) !== '0') || !rg || t.date < rg.from || t.date > rg.to) return;
        gone.push(t);
      });
    });
    var taken = {};
    gone.forEach(function (t) {
      var cand = addedRows.filter(function (a) { return !taken[a.id] && a.date === t.date && a.bankbookId === t.bankbookId && a.kind === t.kind; });
      var amt = num(t.amount), pick = null;
      for (var i = 0; i < cand.length && !pick; i++) {
        if (num(cand[i].amount) === amt) { pick = [cand[i]]; break; }
        for (var j = i + 1; j < cand.length; j++) if (num(cand[i].amount) + num(cand[j].amount) === amt) { pick = [cand[i], cand[j]]; break; }
      }
      if (!pick) return;
      pick.forEach(function (a) { taken[a.id] = 1; });
      s.guessLog = s.guessLog || [];
      s.guessLog.push({ date: t.date, amount: amt, desc: t.desc, guess: t.guess || null, actual: pick.map(function (a) { return { semok: a.semok || '', amount: num(a.amount) }; }), at: new Date().toISOString().slice(0, 10) });
      s.bookTx = s.bookTx.filter(function (x) { return x !== t; });
      n++;
    });
    return n;
  }
  // 지난 장부에서 "적요 → 세목"이 늘 같은 것을 유사세목 설정으로 만든다
  function learnSimilarity() {
    var s = st(), map = {};
    s.bookTx.forEach(function (t) {
      if (!t.semok || !t.desc || t.desc.length < 2) return;
      var k = t.kind + '|' + t.desc;
      (map[k] = map[k] || {})[t.semok] = ((map[k] || {})[t.semok] || 0) + 1;
    });
    var n = 0;
    Object.keys(map).forEach(function (k) {
      var semoks = Object.keys(map[k]); if (semoks.length !== 1 || map[k][semoks[0]] < 2) return;
      var kind = k.split('|')[0], word = k.slice(kind.length + 1);
      if (C.classify(word, kind, s.similarity)) return; // 이미 분류됨
      var rule = s.similarity.find(function (r) { return r.kind === kind && r.semok === semoks[0]; });
      if (!rule) { rule = { id: S.uid('s'), kind: kind, semok: semoks[0], keywords: [] }; s.similarity.push(rule); }
      rule.keywords.push(word); n++;
    });
    return n;
  }

  // ---------- 직원 ----------
  function employeeRows(tb) {
    return tb.rows.map(function (o) {
      return {
        name: String(C.pick(o, ['이름', '성명']) || '').trim(),
        rrn: String(C.pick(o, ['주민번호', '주민등록번호']) || '').trim(),
        posi: String(C.pick(o, ['직원유형', '직급', '직종', '직책']) || '').trim(),
        contract: String(C.pick(o, ['근무자구분', '근로계약']) || '').trim() || '상용직',
        status: String(C.pick(o, ['재직상태']) || '').trim() || '재직',
        workStart: C.normDate(C.pick(o, ['입사일', '업무시작일'])), workEnd: C.normDate(C.pick(o, ['퇴사일', '업무종료일'])),
        phone: String(C.pick(o, ['연락처', '휴대폰', '전화']) || '').trim(), email: String(C.pick(o, ['이메일', 'Email']) || '').trim(),
        address: String(C.pick(o, ['주소']) || '').trim(), srv: String(C.pick(o, ['서비스유형', '서비스']) || '').trim(),
        bank: String(C.pick(o, ['은행']) || '').trim(), account: String(C.pick(o, ['계좌번호']) || '').trim(), holder: String(C.pick(o, ['예금주']) || '').trim()
      };
    }).filter(function (e) { return e.name && !/^(합계|총계)$/.test(e.name); });
  }
  function sameRrn(a, b) { var x = String(a || '').replace(/\D/g, ''), y = String(b || '').replace(/\D/g, ''); return x && y && x.slice(0, 7) === y.slice(0, 7); }
  function importPeople(list, rows) {
    var added = 0, updated = 0;
    rows.forEach(function (r) {
      var cur = list.find(function (x) { return x.name === r.name && (!x.rrn || !r.rrn || sameRrn(x.rrn, r.rrn)); });
      if (cur) { Object.keys(r).forEach(function (k) { if (r[k] && !cur[k]) cur[k] = r[k]; }); updated++; }
      else { r.id = S.uid(list === st().employees ? 'e' : 'r'); list.push(r); added++; }
    });
    return { added: added, updated: updated };
  }

  // ---------- 수급자 ----------
  function recipientRows(tb) {
    return tb.rows.map(function (o) {
      var birth = C.normDate(C.pick(o, ['생년월일']));
      return {
        name: String(C.pick(o, ['이름', '수급자성명', '성명', '수급자']) || '').trim(),
        rrn: String(C.pick(o, ['주민번호', '주민등록번호']) || '').trim(), birth: birth,
        ltcNo: String(C.pick(o, ['인정번호', '인정관리번호']) || '').trim(),
        grade: String(C.pick(o, ['등급', '장기요양등급']) || '').trim(),
        copayType: C.copayTypeFromText(C.pick(o, ['본인부담금구분', '본인부담금', '본인부담'])) || '일반(15%)',
        phone: String(C.pick(o, ['연락처']) || '').trim(), status: String(C.pick(o, ['수급자상태', '상태']) || '').trim() || '수급중',
        guardian: String(C.pick(o, ['보호자명', '보호자']) || '').trim(), guardianPhone: String(C.pick(o, ['보호자연락처']) || '').trim(),
        address: String(C.pick(o, ['주소']) || '').trim()
      };
    }).filter(function (r) { return r.name && !/^(합계|총계)$/.test(r.name); });
  }


  // ---------- 크롬에서 넘겨받기 ----------
  // 실버원 창에서 이 창을 열고 postMessage로 자료를 보낸다. 실버원 주소에서 온 것만 받는다.
  // 주민번호·계좌번호는 이 길로 받지 않는다 (엑셀 리스트로만 채움).
  var NO_ID = function (o) { var c = Object.assign({}, o); delete c.rrn; delete c.account; delete c.holder; return c; };
  var lastBridgeId = null;
  window.addEventListener('message', function (e) {
    if (!/^https:\/\/(www\.)?silverone\.kr$/.test(e.origin)) return;
    var d = e.data; if (!d || d.type !== 'silverone-import') return;
    if (d.id && d.id === lastBridgeId) { try { e.source.postMessage({ type: 'silverone-import-ack', got: ['again'] }, e.origin); } catch (err) { /* 무시 */ } return; }
    lastBridgeId = d.id;
    var got = [];
    if (Array.isArray(d.ledger) && d.ledger.length) {
      var rows = d.ledger.map(function (r) {
        var kind = r.kind === 'in' ? 'in' : 'out';
        return { date: C.normDate(r.date), kind: kind, amount: num(r.amount), account: String(r.account || ''), desc: String(r.desc || ''), semokText: String(r.semokText || ''), semok: C.semokFromText(r.semokText, kind), fund: String(r.fund || ''), srv: String(r.srv || ''), recip: String(r.recip || ''), ok: true };
      }).filter(function (r) { return r.date && r.amount; });
      pending.push({ file: '크롬으로 받은 장부', type: 'ledger', rows: rows, summary: ledgerSummary(rows) }); got.push('ledger:' + rows.length);
    }
    if (Array.isArray(d.employees) && d.employees.length) {
      var em = d.employees.map(NO_ID).map(function (r) { r.workStart = C.normDate(r.workStart); r.workEnd = C.normDate(r.workEnd); return r; }).filter(function (r) { return r.name; });
      pending.push({ file: '크롬으로 받은 직원', type: 'employee', rows: em }); got.push('employee:' + em.length);
    }
    if (Array.isArray(d.recipients) && d.recipients.length) {
      var rc = d.recipients.map(NO_ID).map(function (r) { r.copayType = C.copayTypeFromText(r.copayType) || '일반(15%)'; r.birth = C.normDate(r.birth); return r; }).filter(function (r) { return r.name; });
      pending.push({ file: '크롬으로 받은 수급자', type: 'recipient', rows: rc }); got.push('recipient:' + rc.length);
    }
    if (Array.isArray(d.bankbooks) && d.bankbooks.length) {
      pending.push({ file: '크롬으로 받은 계좌', type: 'bankbook', rows: d.bankbooks.map(NO_ID) }); got.push('bankbook:' + d.bankbooks.length);
    }
    if (Array.isArray(d.similarity) && d.similarity.length) {
      pending.push({ file: '크롬으로 받은 유사세목', type: 'similarity', rows: d.similarity }); got.push('similarity:' + d.similarity.length);
    }
    if (U.route() !== 'company/import') location.hash = '#company/import'; else U.render();
    try { e.source.postMessage({ type: 'silverone-import-ack', got: got }, e.origin); } catch (err) { /* 무시 */ }
  });
  // ---------- 케어포 수납대장(7-8) 넘겨받기 ----------
  // 케어포 창에서 이 창을 열고 { type:'carefor-pay', id, from, to, rows:[{date,name,total,copay,meal}] } 를 보낸다.
  // 이름·금액만 받는다. 같은 기간의 이전 자료는 새 자료로 바꾼다.
  var lastPayId = null;
  window.addEventListener('message', function (e) {
    if (!/^https:\/\/dn\.carefor\.co\.kr$/.test(e.origin)) return;
    var d = e.data; if (!d || d.type !== 'carefor-pay' || !Array.isArray(d.rows)) return;
    if (d.id && d.id === lastPayId) { try { e.source.postMessage({ type: 'carefor-pay-ack', got: 'again' }, e.origin); } catch (err) { /* 무시 */ } return; }
    lastPayId = d.id;
    var s = st(), from = C.normDate(d.from), to = C.normDate(d.to);
    var rows = d.rows.map(function (r) { return { date: C.normDate(String(r.date).replace(/\./g, '-')), name: String(r.name || '').trim(), total: num(r.total), copay: num(r.copay), meal: num(r.meal) }; })
      .filter(function (r) { return r.date && r.total && r.name; });
    s.careforPay = (s.careforPay || []).filter(function (p) { return !(from && to && p.date >= from && p.date <= to); }).concat(rows);
    var g = window.Acnt && window.Acnt.runGuess ? window.Acnt.runGuess() : 0;
    S.save(); U.toast('케어포 수납대장 ' + rows.length + '줄을 받았습니다.'); U.render();
    try { e.source.postMessage({ type: 'carefor-pay-ack', got: rows.length, guessed: g }, e.origin); } catch (err) { /* 무시 */ }
  });
  function importBankbooks(rows) {
    var s = st(), n = 0;
    rows.forEach(function (r) {
      var alias = String(r.alias || '').trim(); if (!alias) return;
      var b = s.bankbooks.find(function (x) { return x.alias === alias; });
      var fields = { bank: r.bank || '', type: r.type || '법인계좌', fund: C.FUNDS.indexOf(r.fund) >= 0 ? r.fund : '수익사업', srv: C.SERVICES.indexOf(r.srv) >= 0 ? r.srv : '', status: /해지/.test(r.status || '') ? '해지' : '정상' };
      if (b) Object.keys(fields).forEach(function (k) { if (fields[k] && !b[k]) b[k] = fields[k]; });
      else { s.bankbooks.push(Object.assign({ id: S.uid('bb'), alias: alias, number: '', holder: s.company.name, openingDate: new Date().getFullYear() + '-01-01', openingBalance: 0, fromSilverone: true }, fields)); n++; }
    });
    return n;
  }
  function importSimilarity(rows) {
    var s = st(), n = 0;
    rows.forEach(function (r) {
      var kind = r.kind === 'in' ? 'in' : 'out', code = C.semokFromText(r.semokText || r.semok, kind); if (!code) return;
      var kws = (Array.isArray(r.keywords) ? r.keywords : String(r.keywords || '').split(/[,\n]/)).map(function (k) { return String(k).trim(); }).filter(Boolean);
      if (!kws.length) return;
      var rule = s.similarity.find(function (x) { return x.kind === kind && x.semok === code; });
      if (!rule) { rule = { id: S.uid('s'), kind: kind, semok: code, keywords: [] }; s.similarity.push(rule); }
      kws.forEach(function (k) { if (rule.keywords.indexOf(k) < 0) { rule.keywords.push(k); n++; } });
    });
    return n;
  }

  // ---------- 화면 ----------
  U.page('company/import', {
    title: '실버원 자료 가져오기',
    render: function () {
      var h = U.title('실버원 자료 가져오기') +
        '<div class="panel notice"><div class="panel-h">순서</div><ol>' +
        '<li>실버원에 로그인해서 아래 파일을 내려받습니다.<table class="grid" style="margin:6px 0"><thead><tr><th>실버원 화면</th><th>누를 버튼</th><th>참고</th></tr></thead><tbody>' +
        '<tr><td>수급자 관리</td><td class="c"><b>엑셀 수급자 리스트</b></td><td>장부보다 먼저 올리면 장부의 수급자가 자동 연결됩니다.</td></tr>' +
        '<tr><td>직원 관리</td><td class="c"><b>엑셀 직원 리스트</b></td><td></td></tr>' +
        '<tr><td>회계 &gt; 전체 내역</td><td class="c"><b>거래내역 엑셀</b></td><td>시작일을 <b>올해 1월 1일</b>(또는 옮기고 싶은 첫날), 종료일을 오늘로 바꾸고 [검색]한 뒤 누르세요. 계좌는 "전체 계좌".</td></tr>' +
        '</tbody></table></li>' +
        '<li>내려받은 파일을 아래 상자에 <b>한꺼번에</b> 올리면 종류를 알아서 구분합니다.</li>' +
        '<li>읽은 내용을 확인하고 [옮기기]를 누릅니다. 같은 파일을 두 번 올려도 겹치지 않습니다.</li>' +
        '<li>마지막으로 아래 <b>계좌 시작 잔액</b>을 넣습니다.</li></ol>' +
        '<p class="hint">자료는 이 컴퓨터 안에서만 옮겨지고 어디로도 보내지지 않습니다.</p></div>' +
        '<div class="panel"><div class="panel-h">파일 올리기</div><label class="btn btn-success">엑셀 파일 고르기 (여러 개 가능)<input type="file" id="mgFiles" multiple accept=".xlsx,.xls,.csv,.htm,.html" hidden></label> <span class="hint">.xlsx, .xls, .csv</span>';
      if (pending.length) {
        h += '<table class="grid" style="margin-top:10px"><thead><tr><th>파일</th><th>종류</th><th>읽은 내용</th></tr></thead><tbody>';
        pending.forEach(function (p) {
          var d = '';
          if (p.error) d = '<span class="red">' + esc(p.error) + '</span>';
          else if (p.type === 'ledger') {
            var s = p.summary;
            d = s.count + '건 (' + s.from + ' ~ ' + s.to + ')<br>계좌: ' + Object.keys(s.accounts).map(function (a) { return esc(a) + ' ' + s.accounts[a] + '건'; }).join(', ') +
              (s.noSemok ? '<br><span class="out">세목을 알아보지 못한 거래 ' + s.noSemok + '건' + (s.unknown.length ? ' (' + esc(s.unknown.slice(0, 5).join(', ')) + (s.unknown.length > 5 ? ' 등' : '') + ')' : '') + ': 옮긴 뒤 [장부 내역]에서 골라 주세요.</span>' : '');
          } else if (p.type === 'bank') d = '은행 거래내역 파일입니다. [회계 &gt; 전체 내역]의 [은행 거래내역 엑셀 올리기]로 올려 주세요.';
          else if (p.type === 'bankbook' || p.type === 'similarity') d = p.rows.length + '개';
          else d = p.rows.length + '명';
          h += '<tr><td>' + esc(p.file) + '</td><td class="c">' + esc(TYPE_NAME[p.type] || '알 수 없음') + '</td><td>' + d + '</td></tr>';
        });
        h += '</tbody></table><div class="bar right"><button class="btn btn-default" data-act="mg-clear">비우기</button><button class="btn btn-primary" data-act="mg-run"' + (pending.some(function (p) { return p.rows && p.type !== 'bank'; }) ? '' : ' disabled') + '>옮기기</button></div>';
      }
      h += '</div>';
      // 계좌 시작 잔액
      var books = st().bankbooks;
      h += '<div class="panel"><div class="panel-h">계좌 시작 잔액</div>';
      if (!books.length) h += '<p class="hint">장부 거래내역을 옮기면 계좌가 여기에 나타납니다.</p>';
      else {
        h += '<p>실버원 [회계 &gt; 전체 내역]에서 <b>시작일을 아래 "시작일"과 같게</b> 두고 [검색]하면, 위쪽 계좌 표의 <b>"전 잔액"</b>이 시작 잔액입니다. 그 숫자를 그대로 넣으세요.</p>' +
          '<table class="grid"><thead><tr><th>계좌</th><th>시작일</th><th>시작 잔액</th><th>거래 수</th><th>지금 잔액(계산)</th></tr></thead><tbody>';
        books.forEach(function (b) {
          var txs = st().bookTx.filter(function (t) { return t.bankbookId === b.id; });
          var bal = num(b.openingBalance) + txs.reduce(function (a, t) { return a + C.cashDelta(t); }, 0);
          h += '<tr><td>' + esc(b.alias) + '</td><td class="c"><input type="date" class="mg-od" data-id="' + b.id + '" value="' + esc(b.openingDate || '') + '"></td><td class="c"><input class="money w110 mg-ob" data-id="' + b.id + '" value="' + won(b.openingBalance || 0) + '"></td><td class="r">' + txs.length + '</td><td class="r b">' + won(bal) + '</td></tr>';
        });
        h += '</tbody></table><p class="hint">"지금 잔액"이 실버원(또는 실제 통장)의 오늘 잔액과 같으면 제대로 옮겨진 것입니다. 은행·계좌번호는 [회계 &gt; 계좌 관리]에서 채울 수 있습니다.</p>';
      }
      return h + '</div>';
    },
    after: function (root) {
      root.querySelector('#mgFiles').addEventListener('change', async function (e) {
        var files = [].slice.call(e.target.files);
        for (var i = 0; i < files.length; i++) {
          var f = files[i], item = { file: f.name };
          try {
            var rows = await window.XlsxLite.read(f);
            var d = detect(rows);
            if (!d) item.error = '어떤 자료인지 알아보지 못했습니다. 실버원에서 받은 원래 파일인지 확인해 주세요.';
            else {
              item.type = d.type;
              item.rows = d.type === 'ledger' ? ledgerRows(d.tb) : d.type === 'employee' ? employeeRows(d.tb) : d.type === 'recipient' ? recipientRows(d.tb) : d.tb.rows;
              if (d.type === 'ledger') item.summary = ledgerSummary(item.rows);
              if (!item.rows.length) item.error = '표는 찾았지만 읽을 줄이 없습니다.';
            }
          } catch (err) { item.error = err.message === 'OLD_XLS' ? '옛날 엑셀(.xls) 형식입니다. 엑셀에서 열어 [다른 이름으로 저장 → Excel 통합 문서(.xlsx)]로 저장한 뒤 다시 올려 주세요.' : '파일을 읽지 못했습니다.'; }
          pending.push(item);
        }
        U.render();
      });
      root.querySelectorAll('.mg-ob, .mg-od').forEach(function (inp) {
        inp.addEventListener('change', function () {
          var b = st().bankbooks.find(function (x) { return x.id === inp.dataset.id; });
          if (inp.classList.contains('mg-ob')) b.openingBalance = num(inp.value); else b.openingDate = inp.value;
          U.commit();
        });
      });
    }
  });
  U.act('mg-clear', function () { pending = []; U.render(); });
  U.act('mg-run', function () {
    var ok = pending.filter(function (p) { return p.rows && !p.error && p.type !== 'bank'; });
    // 수급자 → 직원 → 장부 순서 (장부의 수급자 연결 때문)
    var order = { bankbook: 0, similarity: 0, recipient: 1, employee: 2, ledger: 3 };
    ok.sort(function (a, b) { return order[a.type] - order[b.type]; });
    var msg = [];
    ok.forEach(function (p) {
      if (p.type === 'bankbook') msg.push('계좌 ' + importBankbooks(p.rows) + '개 추가');
      if (p.type === 'similarity') msg.push('유사세목 낱말 ' + importSimilarity(p.rows) + '개 추가');
      if (p.type === 'recipient') { var r = importPeople(st().recipients, p.rows); msg.push('수급자 ' + r.added + '명 추가' + (r.updated ? ', ' + r.updated + '명은 이미 있어 빈 칸만 채움' : '')); }
      if (p.type === 'employee') { var e = importPeople(st().employees, p.rows); msg.push('직원 ' + e.added + '명 추가' + (e.updated ? ', ' + e.updated + '명은 이미 있어 빈 칸만 채움' : '')); }
      if (p.type === 'ledger') { var l = importLedger(p.rows); msg.push('장부 ' + l.added + '건 추가' + (l.dup ? ' (이미 있는 ' + l.dup + '건 건너뜀)' : '') + (l.newBooks ? ', 계좌 ' + l.newBooks + '개 만듦' : '') + (l.filled ? ', 실버원에서 새로 정한 세목 ' + l.filled + '건 반영 → [회계 > 세목 추천·비교]에서 확인' : '') + (l.replaced ? ', 실버원에서 나눈 입금 ' + l.replaced + '건 반영' : '') + (l.learned ? ', 유사세목 ' + l.learned + '개 배움' : '')); }
    });
    pending = pending.filter(function (p) { return ok.indexOf(p) < 0; });
    S.save(); U.render();
    alert('옮겼습니다.\n\n' + msg.join('\n') + '\n\n이제 아래 [계좌 시작 잔액]을 넣어 주세요.');
  });

  window.Migrate = { detect: detect, ledgerRows: ledgerRows, employeeRows: employeeRows, recipientRows: recipientRows, importLedger: importLedger, importPeople: importPeople, learnSimilarity: learnSimilarity };
})();
