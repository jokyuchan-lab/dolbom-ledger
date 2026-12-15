/*
 * 돌봄장부 - 화면
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store;
  var won = C.won, num = C.num;
  var $main, editingTxId = null;

  // ---------- 작은 도구들 ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function st() { return S.get(); }
  function year() { return Number(st().ui.year); }
  function unit() { return st().ui.unit; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + C.pad(d.getMonth() + 1, 2) + '-' + C.pad(d.getDate(), 2);
  }
  function thisMonth() { return today().slice(0, 7); }
  function accName(id, full) {
    var a = S.account(id);
    if (!a) return '(삭제된 과목)';
    return full ? a.gwan + ' > ' + a.hang + ' > ' + a.mok : a.mok;
  }
  function txs(opts) {
    opts = opts || {};
    var u = opts.unit !== undefined ? opts.unit : unit();
    return st().transactions.filter(function (t) {
      return u === '전체' || t.unit === u;
    });
  }
  function yearRange(y) { return { from: y + '-01-01', to: y + '-12-31' }; }
  function monthEnd(m) {
    var y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7));
    return m + '-' + C.pad(new Date(y, mm, 0).getDate(), 2);
  }
  function openingFor(u) {
    // 시작 잔액은 회계단위 '전체' 기준. 특정 단위만 볼 때는 0에서 시작합니다.
    return u === '전체' ? num(st().openingBalance) : 0;
  }
  function budgetFor(y, u) {
    var b = st().budgets;
    if (u !== '전체') return b[y + '|' + u] || {};
    var sum = {};
    st().units.forEach(function (x) {
      var one = b[y + '|' + x] || {};
      Object.keys(one).forEach(function (k) { sum[k] = (sum[k] || 0) + num(one[k]); });
    });
    return sum;
  }
  function accountOptions(kind, selected) {
    var html = '', lastGwan = null;
    st().accounts.filter(function (a) { return a.kind === kind && a.active !== false; }).forEach(function (a) {
      if (a.gwan !== lastGwan) {
        if (lastGwan !== null) html += '</optgroup>';
        html += '<optgroup label="' + esc(a.gwan) + '">';
        lastGwan = a.gwan;
      }
      html += '<option value="' + a.id + '"' + (a.id === selected ? ' selected' : '') + '>' +
        esc(a.hang + ' · ' + a.mok) + '</option>';
    });
    if (lastGwan !== null) html += '</optgroup>';
    return html;
  }
  function unitOptions(selected, withAll) {
    var list = (withAll ? ['전체'] : []).concat(st().units);
    return list.map(function (u) {
      return '<option' + (u === selected ? ' selected' : '') + '>' + esc(u) + '</option>';
    }).join('');
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function downloadCSV(name, rows) {
    download(name, '﻿' + C.toCSV(rows), 'text/csv;charset=utf-8');
  }
  function formData(form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else o[el.name] = el.value;
    });
    return o;
  }
  function commit(msg) { S.save(); render(); if (msg) toast(msg); }
  function pageHead(title, desc, actions) {
    return '<div class="page-head"><div><h1>' + title + '</h1>' + (desc ? '<p class="desc">' + desc + '</p>' : '') +
      '</div><div class="head-actions no-print">' + (actions || '') + '</div></div>';
  }
  function printHeader(title) {
    var o = st().org;
    return '<div class="print-only print-title"><h2>' + esc(title) + '</h2><div>' +
      esc(o.name || '') + (o.code ? ' (기관기호 ' + esc(o.code) + ')' : '') + ' · 회계단위: ' + esc(unit()) + '</div></div>';
  }

  // ---------- 화면 목록 ----------
  var PAGES = {
    dashboard: { title: '한눈에 보기', render: renderDashboard },
    entry: { title: '수입·지출 입력', render: renderEntry },
    cashbook: { title: '현금출납부', render: renderCashbook },
    ledger: { title: '총계정원장', render: renderLedger },
    budget: { title: '예산 편성', render: renderBudget },
    report: { title: '세입·세출 명세서 / 결산', render: renderReport },
    payroll: { title: '급여대장', render: renderPayroll },
    copay: { title: '수급자 본인부담금', render: renderCopay },
    donation: { title: '후원금 관리', render: renderDonation },
    settings: { title: '설정·백업', render: renderSettings }
  };

  function route() { var r = (location.hash || '#dashboard').slice(1).split('?')[0]; return PAGES[r] ? r : 'dashboard'; }

  function render() {
    var r = route();
    document.querySelectorAll('.nav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('href') === '#' + r);
    });
    var ys = document.getElementById('yearSel');
    var years = {};
    for (var y = new Date().getFullYear() - 3; y <= new Date().getFullYear() + 2; y++) years[y] = 1;
    st().transactions.forEach(function (t) { years[t.date.slice(0, 4)] = 1; });
    years[year()] = 1;
    ys.innerHTML = Object.keys(years).sort().map(function (y) {
      return '<option value="' + y + '"' + (Number(y) === year() ? ' selected' : '') + '>' + y + '년</option>';
    }).join('');
    document.getElementById('unitSel').innerHTML = unitOptions(unit(), true);
    document.getElementById('orgName').textContent = st().org.name || '기관명을 [설정]에서 입력하세요';
    $main.innerHTML = PAGES[r].render();
    if (PAGES[r].after) PAGES[r].after();
    document.title = PAGES[r].title + ' - 돌봄장부';
  }

  // =====================================================
  // 1. 한눈에 보기
  // =====================================================
  function renderDashboard() {
    var y = year(), r = yearRange(y), list = txs();
    var cb = C.cashbook(list, openingFor(unit()), r.from, r.to);
    var months = C.monthly(list, y);
    var maxV = Math.max.apply(null, months.map(function (m) { return Math.max(m.income, m.expense); }).concat([1]));
    var budget = budgetFor(y, unit());
    var actual = C.sumByAccount(list, r.from, r.to);
    var outRep = C.budgetReport(st().accounts, 'out', budget, actual);
    var unpaid = st().copays.filter(function (c) { return !c.paid && c.month.slice(0, 4) === String(y); });
    var unpaidSum = unpaid.reduce(function (s, c) { return s + num(c.copay) + num(c.nonCovered); }, 0);
    var empty = st().transactions.length === 0;

    var html = pageHead(y + '년 한눈에 보기', '회계단위: ' + esc(unit()));
    if (empty) {
      html += '<div class="card hint"><h3>처음 오셨나요?</h3><ol>' +
        '<li><a href="#settings">설정</a>에서 기관 정보와 회계단위(방문요양, 주야간보호 등), 시작 잔액을 입력하세요.</li>' +
        '<li><a href="#budget">예산 편성</a>에서 올해 예산을 과목별로 넣으세요.</li>' +
        '<li><a href="#entry">수입·지출 입력</a>에서 통장 거래를 하나씩 입력하면 장부가 자동으로 만들어집니다.</li>' +
        '</ol><p>먼저 둘러보고 싶으시면 <button class="btn small" data-action="sample">예시 자료 넣어보기</button>를 눌러 보세요. (나중에 설정에서 지울 수 있어요)</p></div>';
    }
    html += '<div class="stats">' +
      stat('올해 수입', cb.income, 'in') + stat('올해 지출', cb.expense, 'out') +
      stat('현재 잔액', cb.closing, 'bal') + stat('미수 본인부담금', unpaidSum, 'warn', unpaid.length + '건') +
      '</div>';

    html += '<div class="grid2"><div class="card"><h3>월별 수입·지출</h3><div class="bars">';
    months.forEach(function (m) {
      html += '<div class="bar-col" title="' + m.month + ' 수입 ' + won(m.income) + ' / 지출 ' + won(m.expense) + '">' +
        '<div class="bar-pair"><div class="bar in" style="height:' + (m.income / maxV * 100) + '%"></div>' +
        '<div class="bar out" style="height:' + (m.expense / maxV * 100) + '%"></div></div>' +
        '<div class="bar-label">' + Number(m.month.slice(5)) + '월</div></div>';
    });
    html += '</div><div class="legend"><span class="dot in"></span>수입 <span class="dot out"></span>지출</div></div>';

    html += '<div class="card"><h3>지출 예산 집행률 (관별)</h3>';
    var gw = outRep.rows.filter(function (x) { return x.level === 'gwan' && (x.budget || x.actual); });
    if (!gw.length) html += '<p class="muted">예산이나 지출이 아직 없습니다.</p>';
    gw.forEach(function (g) {
      var p = g.budget ? Math.min(100, g.actual / g.budget * 100) : 100;
      var over = g.budget && g.actual > g.budget;
      html += '<div class="prog"><div class="prog-top"><span>' + esc(g.name) + '</span><span>' + won(g.actual) + ' / ' +
        (g.budget ? won(g.budget) : '예산 없음') + (g.rate != null ? ' (' + g.rate + '%)' : '') + '</span></div>' +
        '<div class="prog-bar"><div class="' + (over ? 'over' : '') + '" style="width:' + p + '%"></div></div></div>';
    });
    html += '</div></div>';

    var recent = C.sortTx(list).slice(-8).reverse();
    html += '<div class="card"><h3>최근 입력한 거래</h3>' + txTable(recent, false) +
      '<p><a href="#entry">전체 보기 →</a></p></div>';
    return html;
  }
  function stat(label, v, cls, sub) {
    return '<div class="stat ' + cls + '"><div class="stat-label">' + label + '</div><div class="stat-val">' + won(v) +
      '<small>원</small></div>' + (sub ? '<div class="stat-sub">' + sub + '</div>' : '') + '</div>';
  }

  // =====================================================
  // 2. 수입·지출 입력 (결의서)
  // =====================================================
  var entryFilter = { month: '', kind: '', q: '' };
  function renderEntry() {
    var editing = editingTxId ? st().transactions.find(function (t) { return t.id === editingTxId; }) : null;
    var t = editing || { date: today(), kind: 'out', unit: unit() === '전체' ? st().units[0] : unit(), method: '통장' };
    var html = pageHead('수입·지출 입력', '통장·카드·현금으로 들어오고 나간 돈을 한 건씩 입력하세요. 입력하면 현금출납부, 총계정원장, 결산서가 자동으로 만들어집니다.',
      '<button class="btn" data-action="export-tx">엑셀(CSV)로 내려받기</button>');
    html += '<form class="card form" id="txForm">' +
      '<h3>' + (editing ? '거래 고치기' : '새 거래 입력') + '</h3>' +
      '<div class="seg" role="radiogroup">' +
      '<label class="seg-in"><input type="radio" name="kind" value="in"' + (t.kind === 'in' ? ' checked' : '') + '> 수입</label>' +
      '<label class="seg-out"><input type="radio" name="kind" value="out"' + (t.kind === 'out' ? ' checked' : '') + '> 지출</label></div>' +
      '<div class="fields">' +
      field('날짜', '<input type="date" name="date" required value="' + esc(t.date) + '">') +
      field('회계단위', '<select name="unit">' + unitOptions(t.unit, false) + '</select>') +
      field('과목', '<select name="accountId" id="accSel" required>' + accountOptions(t.kind, t.accountId) + '</select>', 'wide') +
      field('적요 (무엇에 썼나요?)', '<input name="desc" required placeholder="예: 12월 전기요금" value="' + esc(t.desc) + '">', 'wide') +
      field('금액 (원)', '<input name="amount" required inputmode="numeric" class="money" placeholder="0" value="' + (t.amount ? won(t.amount) : '') + '">') +
      field('거래처', '<input name="party" placeholder="예: 한국전력" value="' + esc(t.party) + '">') +
      field('결제수단', '<select name="method">' + ['통장', '카드', '현금', 'CMS', '기타'].map(function (m) {
        return '<option' + (m === t.method ? ' selected' : '') + '>' + m + '</option>';
      }).join('') + '</select>') +
      field('증빙', '<select name="evidence">' + ['', '세금계산서', '계산서', '카드전표', '현금영수증', '영수증', '급여대장', '기타'].map(function (m) {
        return '<option' + (m === (t.evidence || '') ? ' selected' : '') + '>' + m + '</option>';
      }).join('') + '</select>') +
      field('메모', '<input name="memo" value="' + esc(t.memo) + '">', 'wide') +
      '</div><div class="form-actions">' +
      '<button class="btn primary" type="submit">' + (editing ? '고친 내용 저장' : '저장') + '</button>' +
      (editing ? '<button class="btn" type="button" data-action="cancel-edit">취소</button>' : '') +
      (editing && editing.source ? '<span class="muted">이 거래는 ' + sourceLabel(editing.source) + '에서 자동으로 만든 것입니다.</span>' : '') +
      '</div></form>';

    var list = txs().filter(function (x) {
      if (entryFilter.month && x.date.slice(0, 7) !== entryFilter.month) return false;
      if (!entryFilter.month && x.date.slice(0, 4) !== String(year())) return false;
      if (entryFilter.kind && x.kind !== entryFilter.kind) return false;
      if (entryFilter.q) {
        var q = entryFilter.q.toLowerCase();
        if ((x.desc + ' ' + (x.party || '') + ' ' + accName(x.accountId) + ' ' + (x.memo || '')).toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
    list = C.sortTx(list).reverse();
    var sIn = 0, sOut = 0;
    list.forEach(function (x) { if (x.kind === 'in') sIn += num(x.amount); else sOut += num(x.amount); });
    html += '<div class="card"><div class="filters no-print">' +
      '<label>월 <input type="month" id="fMonth" value="' + entryFilter.month + '"></label>' +
      '<label>구분 <select id="fKind"><option value="">전체</option><option value="in"' + (entryFilter.kind === 'in' ? ' selected' : '') + '>수입</option><option value="out"' + (entryFilter.kind === 'out' ? ' selected' : '') + '>지출</option></select></label>' +
      '<label>검색 <input id="fQ" placeholder="적요, 거래처, 과목" value="' + esc(entryFilter.q) + '"></label>' +
      '<span class="sum">' + list.length + '건 · 수입 <b class="c-in">' + won(sIn) + '</b> · 지출 <b class="c-out">' + won(sOut) + '</b></span></div>' +
      txTable(list, true) + '</div>';
    return html;
  }
  PAGES.entry.after = function () {
    var form = document.getElementById('txForm');
    form.querySelectorAll('input[name=kind]').forEach(function (r) {
      r.addEventListener('change', function () {
        document.getElementById('accSel').innerHTML = accountOptions(r.value);
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = formData(form);
      d.kind = form.querySelector('input[name=kind]:checked').value;
      d.amount = num(d.amount);
      if (d.amount <= 0) { toast('금액을 0보다 크게 입력하세요.'); return; }
      if (editingTxId) d.id = editingTxId;
      S.upsertTx(d);
      editingTxId = null;
      commit('저장했습니다.');
    });
    ['fMonth', 'fKind', 'fQ'].forEach(function (id) {
      document.getElementById(id).addEventListener(id === 'fQ' ? 'input' : 'change', function (e) {
        entryFilter[{ fMonth: 'month', fKind: 'kind', fQ: 'q' }[id]] = e.target.value;
        var pos = e.target.selectionStart;
        render();
        var el = document.getElementById(id); el.focus();
        if (id === 'fQ') el.setSelectionRange(pos, pos);
      });
    });
  };
  function field(label, input, cls) {
    return '<label class="field ' + (cls || '') + '"><span>' + label + '</span>' + input + '</label>';
  }
  function sourceLabel(src) {
    var k = (src || '').split(':')[0];
    return { payroll: '급여대장', copay: '본인부담금', donation: '후원금', nhis: '공단부담금' }[k] || '다른 화면';
  }
  function txTable(list, actions) {
    if (!list.length) return '<p class="muted">거래가 없습니다.</p>';
    var html = '<div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>구분</th><th>과목</th><th>적요</th><th>거래처</th>' +
      '<th class="r">금액</th><th>단위</th>' + (actions ? '<th class="no-print"></th>' : '') + '</tr></thead><tbody>';
    list.forEach(function (t) {
      html += '<tr><td>' + t.date + '</td><td><span class="tag ' + t.kind + '">' + (t.kind === 'in' ? '수입' : '지출') + '</span></td>' +
        '<td>' + esc(accName(t.accountId)) + '</td><td>' + esc(t.desc) + (t.source ? ' <span class="auto">자동</span>' : '') + '</td><td>' + esc(t.party) + '</td>' +
        '<td class="r">' + won(t.amount) + '</td><td>' + esc(t.unit) + '</td>' +
        (actions ? '<td class="no-print nowrap"><button class="link" data-action="edit-tx" data-id="' + t.id + '">고치기</button>' +
          '<button class="link" data-action="print-voucher" data-id="' + t.id + '">결의서</button>' +
          '<button class="link danger" data-action="del-tx" data-id="' + t.id + '">삭제</button></td>' : '') + '</tr>';
    });
    return html + '</tbody></table></div>';
  }

  function printVoucher(id) {
    var t = st().transactions.find(function (x) { return x.id === id; });
    if (!t) return;
    var a = S.account(t.accountId) || {};
    var o = st().org;
    var title = t.kind === 'in' ? '수 입 결 의 서' : '지 출 결 의 서';
    var w = window.open('', '_blank');
    if (!w) { toast('팝업이 막혀 있어요. 브라우저에서 팝업을 허용해 주세요.'); return; }
    w.document.write('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>' + title + '</title>' +
      '<style>body{font-family:"Malgun Gothic",sans-serif;padding:30px;color:#000}h1{text-align:center;letter-spacing:8px;font-size:26px}' +
      'table{width:100%;border-collapse:collapse;margin-top:14px}td,th{border:1px solid #000;padding:10px;font-size:14px}th{background:#f2f2f2;width:18%}' +
      '.sign{width:auto;float:right;margin:0 0 10px}.sign td{width:80px;height:60px;text-align:center;vertical-align:top}.sign th{width:80px;text-align:center}' +
      '.clear{clear:both}</style></head><body>' +
      '<table class="sign"><tr><th>담당</th><th>사무국장</th><th>시설장</th></tr><tr><td></td><td></td><td></td></tr></table><div class="clear"></div>' +
      '<h1>' + title + '</h1>' +
      '<table><tr><th>기관명</th><td>' + esc(o.name) + '</td><th>회계단위</th><td>' + esc(t.unit) + '</td></tr>' +
      '<tr><th>결의일자</th><td>' + t.date + '</td><th>' + (t.kind === 'in' ? '수입' : '지출') + '방법</th><td>' + esc(t.method) + '</td></tr>' +
      '<tr><th>관</th><td>' + esc(a.gwan) + '</td><th>항</th><td>' + esc(a.hang) + '</td></tr>' +
      '<tr><th>목</th><td colspan="3">' + esc(a.mok) + '</td></tr>' +
      '<tr><th>금액</th><td colspan="3"><b>금 ' + won(t.amount) + ' 원정</b></td></tr>' +
      '<tr><th>적요</th><td colspan="3">' + esc(t.desc) + '</td></tr>' +
      '<tr><th>' + (t.kind === 'in' ? '납부자' : '채주(거래처)') + '</th><td>' + esc(t.party) + '</td><th>증빙</th><td>' + esc(t.evidence) + '</td></tr>' +
      '<tr><th>비고</th><td colspan="3">' + esc(t.memo) + '</td></tr></table>' +
      '<p style="margin-top:30px;text-align:center">위와 같이 ' + (t.kind === 'in' ? '수입' : '지출') + '을 결의합니다.</p>' +
      '<script>window.onload=function(){window.print()}<\/script></body></html>');
    w.document.close();
  }

  // =====================================================
  // 3. 현금출납부
  // =====================================================
  var cbMonth = '';
  function renderCashbook() {
    var y = year(), from, to, label;
    if (cbMonth && cbMonth.slice(0, 4) === String(y)) { from = cbMonth + '-01'; to = monthEnd(cbMonth); label = cbMonth.replace('-', '년 ') + '월'; }
    else { cbMonth = ''; from = y + '-01-01'; to = y + '-12-31'; label = y + '년 전체'; }
    var cb = C.cashbook(txs(), openingFor(unit()), from, to);
    var html = pageHead('현금출납부', '날짜순으로 수입과 지출, 잔액을 보여줍니다. (재무·회계 규칙 별지 제11호 서식 항목)',
      '<label>월 선택 <input type="month" id="cbMonth" value="' + cbMonth + '"></label>' +
      '<button class="btn" data-action="cb-csv">CSV</button><button class="btn" data-action="print">인쇄</button>');
    html += printHeader('현금출납부 (' + label + ')');
    html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>과목</th><th>적요</th><th>거래처</th>' +
      '<th class="r">수입</th><th class="r">지출</th><th class="r">잔액</th></tr></thead><tbody>' +
      '<tr class="sub"><td>' + from + '</td><td colspan="5">전기(前期) 이월</td><td class="r">' + won(cb.opening) + '</td></tr>';
    cb.rows.forEach(function (r) {
      html += '<tr><td>' + r.tx.date + '</td><td>' + esc(accName(r.tx.accountId)) + '</td><td>' + esc(r.tx.desc) + '</td><td>' + esc(r.tx.party) + '</td>' +
        '<td class="r c-in">' + (r.income ? won(r.income) : '') + '</td><td class="r c-out">' + (r.expense ? won(r.expense) : '') + '</td><td class="r">' + won(r.balance) + '</td></tr>';
    });
    html += '<tr class="total"><td colspan="4">합계</td><td class="r">' + won(cb.income) + '</td><td class="r">' + won(cb.expense) + '</td><td class="r">' + won(cb.closing) + '</td></tr>' +
      '</tbody></table></div></div>';
    PAGES.cashbook._last = { cb: cb, label: label };
    return html;
  }
  PAGES.cashbook.after = function () {
    document.getElementById('cbMonth').addEventListener('change', function (e) {
      cbMonth = e.target.value;
      if (cbMonth) st().ui.year = Number(cbMonth.slice(0, 4));
      commit();
    });
  };

  // =====================================================
  // 4. 총계정원장
  // =====================================================
  var ledgerAcc = '';
  function renderLedger() {
    var y = year(), r = yearRange(y);
    var actual = C.sumByAccount(txs(), r.from, r.to);
    var html = pageHead('총계정원장', '과목(목)별로 거래를 모아 보여줍니다. (재무·회계 규칙 별지 제12호 서식 항목)',
      '<button class="btn" data-action="print">인쇄</button>');
    html += printHeader('총계정원장 (' + y + '년)');
    html += '<div class="card no-print"><label class="field wide"><span>과목 선택</span><select id="ledgerAcc"><option value="">전체 과목 요약</option>' +
      '<optgroup label="수입">' + accountOptions('in', ledgerAcc).replace(/<\/?optgroup[^>]*>/g, '') + '</optgroup>' +
      '<optgroup label="지출">' + accountOptions('out', ledgerAcc).replace(/<\/?optgroup[^>]*>/g, '') + '</optgroup></select></label></div>';
    if (!ledgerAcc) {
      html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>구분</th><th>관</th><th>항</th><th>목</th><th class="r">' + y + '년 누계</th></tr></thead><tbody>';
      st().accounts.forEach(function (a) {
        if (!actual[a.id]) return;
        html += '<tr><td><span class="tag ' + a.kind + '">' + (a.kind === 'in' ? '수입' : '지출') + '</span></td><td>' + esc(a.gwan) + '</td><td>' + esc(a.hang) + '</td>' +
          '<td><button class="link" data-action="ledger-pick" data-id="' + a.id + '">' + esc(a.mok) + '</button></td><td class="r">' + won(actual[a.id]) + '</td></tr>';
      });
      html += '</tbody></table></div></div>';
      return html;
    }
    var list = C.sortTx(txs().filter(function (t) { return t.accountId === ledgerAcc && t.date >= r.from && t.date <= r.to; }));
    var acc = S.account(ledgerAcc);
    var budget = num(budgetFor(y, unit())[ledgerAcc]);
    var cum = 0;
    html += '<div class="card"><h3>' + esc(accName(ledgerAcc, true)) + '</h3><p class="muted">예산액 ' + won(budget) + '원</p>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>적요</th><th>거래처</th><th class="r">금액</th><th class="r">누계</th>' +
      (acc && acc.kind === 'out' ? '<th class="r">예산 잔액</th>' : '') + '</tr></thead><tbody>';
    list.forEach(function (t) {
      cum += num(t.amount);
      html += '<tr><td>' + t.date + '</td><td>' + esc(t.desc) + '</td><td>' + esc(t.party) + '</td><td class="r">' + won(t.amount) + '</td><td class="r">' + won(cum) + '</td>' +
        (acc && acc.kind === 'out' ? '<td class="r">' + won(budget - cum) + '</td>' : '') + '</tr>';
    });
    html += '<tr class="total"><td colspan="3">합계</td><td class="r">' + won(cum) + '</td><td></td>' + (acc && acc.kind === 'out' ? '<td></td>' : '') + '</tr></tbody></table></div></div>';
    return html;
  }
  PAGES.ledger.after = function () {
    document.getElementById('ledgerAcc').addEventListener('change', function (e) { ledgerAcc = e.target.value; render(); });
  };

  // =====================================================
  // 5. 예산 편성
  // =====================================================
  function renderBudget() {
    var y = year();
    var html = pageHead(y + '년 예산 편성', '과목별 예산을 입력하세요. 예산은 회계단위별로 따로 저장됩니다. 회계연도 시작 5일 전까지 정보시스템에 제출해야 합니다.',
      '<button class="btn" data-action="copy-budget">작년 결산액으로 채우기</button>');
    if (unit() === '전체') {
      html += '<div class="card hint">예산은 회계단위별로 입력합니다. 위쪽 <b>회계단위</b>에서 하나를 골라 주세요. (지금은 모든 단위를 합친 금액을 보여줍니다)</div>';
    }
    var b = budgetFor(y, unit());
    var ro = unit() === '전체' ? ' readonly' : '';
    ['in', 'out'].forEach(function (kind) {
      var total = 0;
      html += '<div class="card"><h3>' + (kind === 'in' ? '세입(수입) 예산' : '세출(지출) 예산') + '</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>관</th><th>항</th><th>목</th><th class="r" style="width:200px">예산액 (원)</th></tr></thead><tbody>';
      st().accounts.filter(function (a) { return a.kind === kind && a.active !== false; }).forEach(function (a) {
        total += num(b[a.id]);
        html += '<tr><td>' + esc(a.gwan) + '</td><td>' + esc(a.hang) + '</td><td>' + esc(a.mok) + '</td><td class="r"><input class="money budget-in" data-id="' + a.id + '" value="' + (b[a.id] ? won(b[a.id]) : '') + '"' + ro + '></td></tr>';
      });
      html += '<tr class="total"><td colspan="3">합계</td><td class="r" id="bt-' + kind + '">' + won(total) + '</td></tr></tbody></table></div></div>';
    });
    html += '<div class="card"><b>세입 − 세출 = <span id="bt-diff"></span>원</b> <span class="muted">(0이 되도록 맞추는 것이 원칙입니다. 남는 금액은 예비비로 편성하세요.)</span></div>';
    return html;
  }
  PAGES.budget.after = function () {
    function totals() {
      var b = budgetFor(year(), unit()), t = { in: 0, out: 0 };
      st().accounts.forEach(function (a) { if (a.active !== false) t[a.kind] += num(b[a.id]); });
      document.getElementById('bt-in').textContent = won(t.in);
      document.getElementById('bt-out').textContent = won(t.out);
      document.getElementById('bt-diff').textContent = won(t.in - t.out);
    }
    totals();
    document.querySelectorAll('.budget-in').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var key = year() + '|' + unit();
        if (!st().budgets[key]) st().budgets[key] = {};
        st().budgets[key][inp.dataset.id] = num(inp.value);
        inp.value = num(inp.value) ? won(inp.value) : '';
        S.save(); totals(); toast('예산을 저장했습니다.');
      });
    });
  };

  // =====================================================
  // 6. 세입·세출 명세서 / 결산
  // =====================================================
  function renderReport() {
    var y = year(), r = yearRange(y);
    var budget = budgetFor(y, unit()), actual = C.sumByAccount(txs(), r.from, r.to);
    var html = pageHead(y + '년 세입·세출 명세서 / 결산서', '예산과 실제 집행액을 관·항·목별로 비교합니다. 결산보고서는 다음 해 3월 31일까지 제출합니다.',
      '<button class="btn" data-action="report-csv">CSV</button><button class="btn" data-action="print">인쇄</button>');
    html += printHeader(y + '년도 세입·세출 결산서');
    var tot = {};
    ['in', 'out'].forEach(function (kind) {
      var rep = C.budgetReport(st().accounts, kind, budget, actual);
      tot[kind] = rep.totals;
      html += '<div class="card"><h3>' + (kind === 'in' ? '세입' : '세출') + '</h3><div class="table-wrap"><table class="tbl report"><thead><tr><th>과목</th><th class="r">예산액</th><th class="r">' + (kind === 'in' ? '수입액' : '지출액') + '</th><th class="r">차액</th><th class="r">집행률</th></tr></thead><tbody>';
      rep.rows.forEach(function (row) {
        html += '<tr class="lv-' + row.level + '"><td>' + esc(row.name) + '</td><td class="r">' + won(row.budget) + '</td><td class="r">' + won(row.actual) + '</td><td class="r">' + won(row.diff) + '</td><td class="r">' + (row.rate == null ? '-' : row.rate + '%') + '</td></tr>';
      });
      html += '<tr class="total"><td>합계</td><td class="r">' + won(rep.totals.budget) + '</td><td class="r">' + won(rep.totals.actual) + '</td><td class="r">' + won(rep.totals.diff) + '</td><td></td></tr></tbody></table></div></div>';
    });
    html += '<div class="card"><h3>요약</h3><table class="tbl"><tbody>' +
      '<tr><th>세입 결산액</th><td class="r">' + won(tot.in.actual) + '</td></tr>' +
      '<tr><th>세출 결산액</th><td class="r">' + won(tot.out.actual) + '</td></tr>' +
      '<tr class="total"><th>올해 수입 − 지출 차액</th><td class="r">' + won(tot.in.actual - tot.out.actual) + '</td></tr></tbody></table></div>';
    return html;
  }

  // =====================================================
  // 7. 급여대장
  // =====================================================
  var payMonth = '';
  function renderPayroll() {
    if (!payMonth) payMonth = thisMonth();
    var emps = st().employees;
    var html = pageHead('급여대장', '직원을 등록하고 매달 급여를 계산합니다. 4대보험(근로자·사업주 부담분)은 자동으로 계산되고, 소득세는 국세청 간이세액표 금액을 직접 넣어 주세요.');
    html += '<div class="card no-print"><h3>직원 목록 (' + emps.filter(function (e) { return !e.leftDate; }).length + '명 재직)</h3>' +
      '<form id="empForm" class="fields compact">' +
      field('이름', '<input name="name" required>') + field('직종', '<input name="role" placeholder="요양보호사">') +
      field('회계단위', '<select name="unit">' + unitOptions(st().units[0], false) + '</select>') +
      field('입사일', '<input type="date" name="joinDate">') +
      field('기본급', '<input name="base" class="money" required>') + field('과세 수당', '<input name="taxableAllowance" class="money">') +
      field('비과세(식대 등)', '<input name="nonTaxable" class="money">') + field('월 소득세(간이세액표)', '<input name="incomeTax" class="money">') +
      '<label class="field"><span>4대보험</span><span class="checks"><label><input type="checkbox" name="pension" checked>연금</label><label><input type="checkbox" name="health" checked>건강</label><label><input type="checkbox" name="employment" checked>고용</label></span></label>' +
      '<div class="field"><span>&nbsp;</span><button class="btn primary" type="submit">직원 추가</button></div></form>';
    if (emps.length) {
      html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>직종</th><th>단위</th><th>입사일</th><th class="r">기본급</th><th class="r">과세수당</th><th class="r">비과세</th><th class="r">소득세</th><th>보험</th><th>퇴사일</th><th></th></tr></thead><tbody>';
      emps.forEach(function (e) {
        html += '<tr' + (e.leftDate ? ' class="dim"' : '') + '><td>' + esc(e.name) + '</td><td>' + esc(e.role) + '</td><td>' + esc(e.unit) + '</td><td>' + esc(e.joinDate) + '</td>' +
          '<td class="r"><input class="money mini emp-in" data-id="' + e.id + '" data-k="base" value="' + won(e.base) + '"></td>' +
          '<td class="r"><input class="money mini emp-in" data-id="' + e.id + '" data-k="taxableAllowance" value="' + won(e.taxableAllowance) + '"></td>' +
          '<td class="r"><input class="money mini emp-in" data-id="' + e.id + '" data-k="nonTaxable" value="' + won(e.nonTaxable) + '"></td>' +
          '<td class="r"><input class="money mini emp-in" data-id="' + e.id + '" data-k="incomeTax" value="' + won(e.incomeTax) + '"></td>' +
          '<td>' + ['pension', 'health', 'employment'].filter(function (k) { return e.insured[k]; }).map(function (k) { return { pension: '연', health: '건', employment: '고' }[k]; }).join('·') + '</td>' +
          '<td><input type="date" class="emp-in" data-id="' + e.id + '" data-k="leftDate" value="' + esc(e.leftDate || '') + '"></td>' +
          '<td><button class="link danger" data-action="del-emp" data-id="' + e.id + '">삭제</button></td></tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>';

    var pr = st().payrolls.find(function (p) { return p.month === payMonth; });
    html += '<div class="card"><div class="filters"><label>급여 월 <input type="month" id="payMonth" value="' + payMonth + '"></label>' +
      (pr ? '<button class="btn" data-action="pay-recalc">직원 정보로 다시 계산</button><button class="btn primary" data-action="pay-post">' + (pr.posted ? '지출 장부에 다시 반영' : '지출 장부에 반영') + '</button>' +
        '<button class="btn" data-action="print">인쇄</button><button class="btn" data-action="pay-csv">CSV</button><button class="btn danger-btn" data-action="pay-del">이 달 급여대장 삭제</button>'
        : '<button class="btn primary" data-action="pay-make">이 달 급여대장 만들기</button>') + '</div>';
    if (pr) {
      html += printHeader(payMonth + ' 급여대장');
      html += (pr.posted ? '<p class="ok">✔ 지출 장부에 반영됨 (' + esc(pr.postDate) + ')</p>' : '<p class="muted">아직 지출 장부에 반영하지 않았습니다. 시간외수당이나 기타 공제를 고친 다음 [지출 장부에 반영]을 누르세요.</p>');
      html += '<div class="table-wrap"><table class="tbl pay"><thead><tr><th>이름</th><th class="r">기본급</th><th class="r">과세수당</th><th class="r">시간외 등</th><th class="r">비과세</th><th class="r">지급합계</th>' +
        '<th class="r">국민연금</th><th class="r">건강</th><th class="r">장기요양</th><th class="r">고용</th><th class="r">소득세</th><th class="r">지방세</th><th class="r">기타공제</th><th class="r">공제합계</th><th class="r">실지급액</th></tr></thead><tbody>';
      var T = {};
      pr.rows.forEach(function (row, i) {
        var e = st().employees.find(function (x) { return x.id === row.empId; }) || { name: row.name };
        ['base', 'taxableAllowance', 'overtime', 'nonTaxable', 'gross', 'pension', 'health', 'ltc', 'employment', 'incomeTax', 'localTax', 'otherDeduction', 'deductions', 'net', 'employerShare'].forEach(function (k) { T[k] = (T[k] || 0) + num(row[k]); });
        html += '<tr><td>' + esc(e.name || row.name) + '</td><td class="r">' + won(row.base) + '</td><td class="r">' + won(row.taxableAllowance) + '</td>' +
          '<td class="r"><input class="money mini pay-in" data-i="' + i + '" data-k="overtime" value="' + won(row.overtime) + '"></td>' +
          '<td class="r">' + won(row.nonTaxable) + '</td><td class="r b">' + won(row.gross) + '</td>' +
          '<td class="r">' + won(row.pension) + '</td><td class="r">' + won(row.health) + '</td><td class="r">' + won(row.ltc) + '</td><td class="r">' + won(row.employment) + '</td>' +
          '<td class="r"><input class="money mini pay-in" data-i="' + i + '" data-k="incomeTax" value="' + won(row.incomeTax) + '"></td><td class="r">' + won(row.localTax) + '</td>' +
          '<td class="r"><input class="money mini pay-in" data-i="' + i + '" data-k="otherDeduction" value="' + won(row.otherDeduction) + '"></td>' +
          '<td class="r">' + won(row.deductions) + '</td><td class="r b">' + won(row.net) + '</td></tr>';
      });
      html += '<tr class="total"><td>합계</td>' + ['base', 'taxableAllowance', 'overtime', 'nonTaxable', 'gross', 'pension', 'health', 'ltc', 'employment', 'incomeTax', 'localTax', 'otherDeduction', 'deductions', 'net'].map(function (k) { return '<td class="r">' + won(T[k]) + '</td>'; }).join('') + '</tr></tbody></table></div>' +
        '<p class="muted">사업주 부담 4대보험(산재 포함) 합계: <b>' + won(T.employerShare) + '원</b> · 장부에는 급여(기본급+시간외), 제수당(과세+비과세 수당), 사회보험부담비용(사업주 부담분)으로 나누어 반영됩니다.</p>';
    }
    html += '</div>';
    return html;
  }
  PAGES.payroll.after = function () {
    var f = document.getElementById('empForm');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var d = formData(f);
      st().employees.push({
        id: S.uid('e'), name: d.name, role: d.role, unit: d.unit, joinDate: d.joinDate,
        base: num(d.base), taxableAllowance: num(d.taxableAllowance), nonTaxable: num(d.nonTaxable), incomeTax: num(d.incomeTax),
        insured: { pension: d.pension, health: d.health, employment: d.employment }
      });
      commit('직원을 추가했습니다.');
    });
    document.querySelectorAll('.emp-in').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var e = st().employees.find(function (x) { return x.id === inp.dataset.id; });
        e[inp.dataset.k] = inp.dataset.k === 'leftDate' ? inp.value : num(inp.value);
        commit('저장했습니다.');
      });
    });
    document.getElementById('payMonth').addEventListener('change', function (e) { payMonth = e.target.value || thisMonth(); render(); });
    document.querySelectorAll('.pay-in').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var pr = currentPayroll(), row = pr.rows[Number(inp.dataset.i)];
        row[inp.dataset.k] = num(inp.value);
        Object.assign(row, C.calcPay(row, st().rates));
        commit('다시 계산했습니다.' + (pr.posted ? ' 장부에도 반영하려면 [지출 장부에 다시 반영]을 누르세요.' : ''));
      });
    });
  };
  function currentPayroll() { return st().payrolls.find(function (p) { return p.month === payMonth; }); }
  function activeEmployees(month) {
    var end = monthEnd(month), start = month + '-01';
    return st().employees.filter(function (e) {
      return (!e.joinDate || e.joinDate <= end) && (!e.leftDate || e.leftDate >= start);
    });
  }
  function makePayRows(month, old) {
    return activeEmployees(month).map(function (e) {
      var prev = old ? old.find(function (r) { return r.empId === e.id; }) : null;
      var input = {
        base: e.base, taxableAllowance: e.taxableAllowance, nonTaxable: e.nonTaxable, insured: e.insured,
        overtime: prev ? prev.overtime : 0, otherDeduction: prev ? prev.otherDeduction : 0,
        incomeTax: e.incomeTax
      };
      return Object.assign({ empId: e.id, name: e.name, unit: e.unit, insured: e.insured }, C.calcPay(input, st().rates));
    });
  }
  function postPayroll(pr) {
    var src = 'payroll:' + pr.id;
    S.removeTxBySource(src);
    var byUnit = {};
    pr.rows.forEach(function (r) {
      var u = r.unit || st().units[0];
      if (!byUnit[u]) byUnit[u] = { wage: 0, allow: 0, ins: 0 };
      byUnit[u].wage += num(r.base) + num(r.overtime);
      byUnit[u].allow += num(r.taxableAllowance) + num(r.nonTaxable);
      byUnit[u].ins += num(r.employerShare);
    });
    var date = monthEnd(pr.month);
    Object.keys(byUnit).forEach(function (u) {
      [['급여', byUnit[u].wage, '급여'], ['제수당', byUnit[u].allow, '수당'], ['사회보험부담비용', byUnit[u].ins, '4대보험 사업주 부담분']].forEach(function (x) {
        var acc = S.accountByMok('out', x[0]);
        if (!acc || !x[1]) return;
        S.upsertTx({ date: date, kind: 'out', unit: u, accountId: acc.id, desc: pr.month.replace('-', '년 ') + '월 ' + x[2], amount: x[1], party: '직원', method: '통장', evidence: '급여대장', source: src });
      });
    });
    pr.posted = true; pr.postDate = today();
  }

  // =====================================================
  // 8. 수급자 본인부담금
  // =====================================================
  var copayMonth = '';
  function renderCopay() {
    if (!copayMonth) copayMonth = thisMonth();
    var recs = st().recipients;
    var html = pageHead('수급자 본인부담금', '수급자별로 매달 급여비용과 본인부담금을 기록하고, 입금되면 체크하세요. 체크하면 수입 장부에 자동으로 들어갑니다.');
    html += '<div class="card no-print"><h3>수급자 목록</h3><form id="recForm" class="fields compact">' +
      field('이름', '<input name="name" required>') + field('장기요양등급', '<select name="grade">' + ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급'].map(function (g) { return '<option>' + g + '</option>'; }).join('') + '</select>') +
      field('인정번호', '<input name="ltcNo">') +
      field('본인부담률', '<select name="rate"><option value="15">일반 15%</option><option value="9">감경 9%</option><option value="6">감경 6%</option><option value="0">기초수급 0%</option><option value="20">시설 20%</option></select>') +
      field('회계단위', '<select name="unit">' + unitOptions(st().units[0], false) + '</select>') +
      field('보호자 연락처', '<input name="phone">') +
      '<div class="field"><span>&nbsp;</span><button class="btn primary" type="submit">수급자 추가</button></div></form>';
    if (recs.length) {
      html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>이름</th><th>등급</th><th>인정번호</th><th>부담률</th><th>단위</th><th>연락처</th><th>퇴소</th><th></th></tr></thead><tbody>';
      recs.forEach(function (r) {
        html += '<tr' + (r.left ? ' class="dim"' : '') + '><td>' + esc(r.name) + '</td><td>' + esc(r.grade) + '</td><td>' + esc(r.ltcNo) + '</td><td>' + r.rate + '%</td><td>' + esc(r.unit) + '</td><td>' + esc(r.phone) + '</td>' +
          '<td><input type="checkbox" class="rec-left" data-id="' + r.id + '"' + (r.left ? ' checked' : '') + '></td>' +
          '<td><button class="link danger" data-action="del-rec" data-id="' + r.id + '">삭제</button></td></tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>';

    var rows = st().copays.filter(function (c) { return c.month === copayMonth; });
    var nhisSrc = 'nhis:' + copayMonth;
    var nhisPosted = st().transactions.some(function (t) { return t.source && t.source.indexOf(nhisSrc) === 0; });
    html += '<div class="card"><div class="filters"><label>청구 월 <input type="month" id="copayMonth" value="' + copayMonth + '"></label>' +
      '<button class="btn" data-action="copay-fill">이 달 수급자 불러오기</button>' +
      (rows.length ? '<button class="btn primary" data-action="nhis-post">' + (nhisPosted ? '공단부담금 입금 다시 반영' : '공단부담금 입금 반영') + '</button><button class="btn" data-action="print">인쇄</button>' : '') + '</div>';
    if (rows.length) {
      html += printHeader(copayMonth + ' 본인부담금 청구·수납 현황');
      html += '<div class="table-wrap"><table class="tbl"><thead><tr><th>수급자</th><th class="r">급여비용 총액</th><th>부담률</th><th class="r">본인부담금</th><th class="r">공단부담금</th><th class="r">비급여(식재료 등)</th><th class="r">청구 합계</th><th>입금</th><th>입금일</th><th class="no-print"></th></tr></thead><tbody>';
      var T = { total: 0, copay: 0, nhis: 0, non: 0, bill: 0, paid: 0 };
      rows.forEach(function (c) {
        var r = recs.find(function (x) { return x.id === c.recipientId; }) || { name: '(삭제됨)' };
        var bill = num(c.copay) + num(c.nonCovered);
        T.total += num(c.totalCost); T.copay += num(c.copay); T.nhis += num(c.totalCost) - num(c.copay); T.non += num(c.nonCovered); T.bill += bill; if (c.paid) T.paid += bill;
        html += '<tr><td>' + esc(r.name) + '</td>' +
          '<td class="r"><input class="money mini cp-in" data-id="' + c.id + '" data-k="totalCost" value="' + won(c.totalCost) + '"' + (c.paid ? ' disabled' : '') + '></td>' +
          '<td>' + c.rate + '%</td><td class="r">' + won(c.copay) + '</td><td class="r">' + won(num(c.totalCost) - num(c.copay)) + '</td>' +
          '<td class="r"><input class="money mini cp-in" data-id="' + c.id + '" data-k="nonCovered" value="' + won(c.nonCovered) + '"' + (c.paid ? ' disabled' : '') + '></td>' +
          '<td class="r b">' + won(bill) + '</td>' +
          '<td><input type="checkbox" class="cp-paid" data-id="' + c.id + '"' + (c.paid ? ' checked' : '') + '></td>' +
          '<td><input type="date" class="cp-date" data-id="' + c.id + '" value="' + esc(c.paidDate || '') + '"></td>' +
          '<td class="no-print"><button class="link danger" data-action="del-copay" data-id="' + c.id + '">삭제</button></td></tr>';
      });
      html += '<tr class="total"><td>합계</td><td class="r">' + won(T.total) + '</td><td></td><td class="r">' + won(T.copay) + '</td><td class="r">' + won(T.nhis) + '</td><td class="r">' + won(T.non) + '</td><td class="r">' + won(T.bill) + '</td><td colspan="3">입금 ' + won(T.paid) + ' / 미수 ' + won(T.bill - T.paid) + '</td></tr></tbody></table></div>';
      html += '<p class="muted">공단부담금 = 급여비용 총액 − 본인부담금. 공단에서 돈이 들어오면 [공단부담금 입금 반영]을 누르면 수입 장부에 들어갑니다.</p>';
    }
    html += '</div>';

    var unpaid = st().copays.filter(function (c) { return !c.paid; });
    if (unpaid.length) {
      html += '<div class="card"><h3>미수금 (아직 안 들어온 본인부담금)</h3><table class="tbl"><thead><tr><th>월</th><th>수급자</th><th>연락처</th><th class="r">금액</th></tr></thead><tbody>';
      unpaid.sort(function (a, b) { return a.month < b.month ? -1 : 1; }).forEach(function (c) {
        var r = recs.find(function (x) { return x.id === c.recipientId; }) || {};
        html += '<tr><td>' + c.month + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.phone) + '</td><td class="r">' + won(num(c.copay) + num(c.nonCovered)) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    return html;
  }
  PAGES.copay.after = function () {
    var f = document.getElementById('recForm');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var d = formData(f);
      st().recipients.push({ id: S.uid('r'), name: d.name, grade: d.grade, ltcNo: d.ltcNo, rate: num(d.rate), unit: d.unit, phone: d.phone });
      commit('수급자를 추가했습니다.');
    });
    document.querySelectorAll('.rec-left').forEach(function (cb) {
      cb.addEventListener('change', function () {
        st().recipients.find(function (r) { return r.id === cb.dataset.id; }).left = cb.checked; commit();
      });
    });
    document.getElementById('copayMonth').addEventListener('change', function (e) { copayMonth = e.target.value || thisMonth(); render(); });
    document.querySelectorAll('.cp-in').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var c = findCopay(inp.dataset.id);
        c[inp.dataset.k] = num(inp.value);
        c.copay = C.calcCopay(c.totalCost, c.rate);
        commit();
      });
    });
    document.querySelectorAll('.cp-date').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var c = findCopay(inp.dataset.id); c.paidDate = inp.value;
        if (c.paid) postCopay(c);
        commit();
      });
    });
    document.querySelectorAll('.cp-paid').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var c = findCopay(cb.dataset.id);
        c.paid = cb.checked;
        if (c.paid) { if (!c.paidDate) c.paidDate = today(); postCopay(c); toast('수입 장부에 넣었습니다.'); }
        else { S.removeTxBySource('copay:' + c.id); toast('수입 장부에서 뺐습니다.'); }
        commit();
      });
    });
  };
  function findCopay(id) { return st().copays.find(function (c) { return c.id === id; }); }
  function postCopay(c) {
    var src = 'copay:' + c.id;
    S.removeTxBySource(src);
    var r = st().recipients.find(function (x) { return x.id === c.recipientId; }) || {};
    var u = r.unit || st().units[0];
    var a1 = S.accountByMok('in', '본인부담금 수입'), a2 = S.accountByMok('in', '식재료비');
    if (a1 && num(c.copay)) S.upsertTx({ date: c.paidDate, kind: 'in', unit: u, accountId: a1.id, desc: c.month.replace('-', '년 ') + '월 본인부담금 (' + r.name + ')', amount: num(c.copay), party: r.name, method: '통장', source: src });
    if (a2 && num(c.nonCovered)) S.upsertTx({ date: c.paidDate, kind: 'in', unit: u, accountId: a2.id, desc: c.month.replace('-', '년 ') + '월 비급여 (' + r.name + ')', amount: num(c.nonCovered), party: r.name, method: '통장', source: src });
  }

  // =====================================================
  // 9. 후원금
  // =====================================================
  function renderDonation() {
    var y = year();
    var list = st().donations.filter(function (d) { return d.date.slice(0, 4) === String(y); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var html = pageHead(y + '년 후원금 관리', '후원금은 전용 계좌로 받고, 받은 내용과 쓴 내용을 공개해야 합니다. 현금 후원은 수입 장부에 자동으로 들어갑니다.',
      '<button class="btn" data-action="don-csv">기부금영수증 발급대장 CSV</button><button class="btn" data-action="print">인쇄</button>');
    html += '<form class="card form no-print" id="donForm"><h3>후원금 받기</h3><div class="fields">' +
      field('받은 날', '<input type="date" name="date" required value="' + today() + '">') +
      field('후원자', '<input name="donor" required>') +
      field('생년월일/사업자번호', '<input name="donorId" placeholder="영수증 발급용">') +
      field('주소', '<input name="address">', 'wide') +
      field('종류', '<select name="type"><option>현금</option><option>물품</option></select>') +
      field('지정 여부', '<select name="designated"><option value="">비지정</option><option value="1">지정</option></select>') +
      field('금액(물품은 환산액)', '<input name="amount" class="money" required>') +
      field('사용 용도/내용', '<input name="purpose" placeholder="예: 어르신 생신잔치">', 'wide') +
      field('회계단위', '<select name="unit">' + unitOptions(st().units[0], false) + '</select>') +
      field('영수증 발급', '<select name="receipt"><option value="1">발급</option><option value="">후원자가 원하지 않음</option></select>') +
      '</div><div class="form-actions"><button class="btn primary" type="submit">저장</button></div></form>';
    html += printHeader(y + '년 후원금 수입 및 기부금영수증 발급대장');
    html += '<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>영수증 번호</th><th>날짜</th><th>후원자</th><th>생년월일/사업자번호</th><th>종류</th><th>지정</th><th>용도</th><th class="r">금액</th><th class="no-print"></th></tr></thead><tbody>';
    var tot = 0;
    list.forEach(function (d) {
      tot += num(d.amount);
      html += '<tr><td>' + esc(d.receiptNo || '미발급') + '</td><td>' + d.date + '</td><td>' + esc(d.donor) + '</td><td>' + esc(d.donorId) + '</td><td>' + esc(d.type) + '</td><td>' + (d.designated ? '지정' : '비지정') + '</td><td>' + esc(d.purpose) + '</td><td class="r">' + won(d.amount) + '</td>' +
        '<td class="no-print nowrap">' + (d.receiptNo ? '<button class="link" data-action="don-receipt" data-id="' + d.id + '">영수증</button>' : '') + '<button class="link danger" data-action="del-don" data-id="' + d.id + '">삭제</button></td></tr>';
    });
    html += '<tr class="total"><td colspan="7">합계</td><td class="r">' + won(tot) + '</td><td class="no-print"></td></tr></tbody></table></div></div>';
    return html;
  }
  PAGES.donation.after = function () {
    var f = document.getElementById('donForm');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var d = formData(f);
      d.id = S.uid('d'); d.amount = num(d.amount); d.designated = !!d.designated;
      if (d.receipt) {
        var y = d.date.slice(0, 4);
        var n = st().donations.filter(function (x) { return x.receiptNo && x.receiptNo.indexOf(y + '-') === 0; }).length + 1;
        d.receiptNo = y + '-' + C.pad(n, 3);
      }
      delete d.receipt;
      st().donations.push(d);
      if (d.type === '현금') {
        var acc = S.accountByMok('in', d.designated ? '지정후원금' : '비지정후원금');
        if (acc) S.upsertTx({ date: d.date, kind: 'in', unit: d.unit, accountId: acc.id, desc: '후원금 (' + d.donor + ')' + (d.purpose ? ' - ' + d.purpose : ''), amount: d.amount, party: d.donor, method: '통장', source: 'donation:' + d.id });
      }
      commit('후원금을 저장했습니다.');
    });
  };
  function printReceipt(id) {
    var d = st().donations.find(function (x) { return x.id === id; });
    var o = st().org;
    var w = window.open('', '_blank');
    if (!w) { toast('팝업이 막혀 있어요. 브라우저에서 팝업을 허용해 주세요.'); return; }
    w.document.write('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>기부금 영수증</title><style>body{font-family:"Malgun Gothic",sans-serif;padding:30px}h1{text-align:center}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{border:1px solid #000;padding:9px}th{background:#f2f2f2;width:22%;text-align:left}</style></head><body>' +
      '<p>일련번호: ' + esc(d.receiptNo) + '</p><h1>기 부 금 영 수 증</h1>' +
      '<h3>① 기부자</h3><table><tr><th>성명(법인명)</th><td>' + esc(d.donor) + '</td><th>생년월일(사업자번호)</th><td>' + esc(d.donorId) + '</td></tr><tr><th>주소</th><td colspan="3">' + esc(d.address) + '</td></tr></table>' +
      '<h3>② 기부금 단체</h3><table><tr><th>단체명</th><td>' + esc(o.name) + '</td><th>사업자등록번호</th><td>' + esc(o.bizNo) + '</td></tr><tr><th>소재지</th><td colspan="3">' + esc(o.address) + '</td></tr></table>' +
      '<h3>③ 기부 내용</h3><table><tr><th>기부일자</th><th>구분</th><th>내용</th><th>금액</th></tr><tr><td>' + d.date + '</td><td>' + esc(d.type) + '</td><td>' + esc(d.purpose) + '</td><td>' + won(d.amount) + '원</td></tr></table>' +
      '<p style="margin-top:30px">위와 같이 기부금을 기부받았음을 증명합니다.</p><p style="text-align:right">' + today() + '<br><br>기부금 수령인: ' + esc(o.name) + ' 대표 ' + esc(o.ceo) + ' (인)</p>' +
      '<p style="font-size:12px;color:#555">※ 국세청 공식 서식(소득세법 시행규칙 별지 제45호의2)과 항목을 대조한 뒤 사용하세요.</p>' +
      '<script>window.onload=function(){window.print()}<\/script></body></html>');
    w.document.close();
  }

  // =====================================================
  // 10. 설정·백업
  // =====================================================
  function renderSettings() {
    var s = st(), o = s.org, r = s.rates;
    var html = pageHead('설정·백업', '');
    html += '<form class="card form" id="orgForm"><h3>기관 정보</h3><div class="fields">' +
      field('기관명', '<input name="name" value="' + esc(o.name) + '">') + field('장기요양기관기호', '<input name="code" value="' + esc(o.code) + '">') +
      field('대표자(시설장)', '<input name="ceo" value="' + esc(o.ceo) + '">') + field('사업자등록번호', '<input name="bizNo" value="' + esc(o.bizNo) + '">') +
      field('주소', '<input name="address" value="' + esc(o.address) + '">', 'wide') + field('전화', '<input name="phone" value="' + esc(o.phone) + '">') +
      '</div><h3>회계단위 (급여 종류별로 회계를 나눕니다)</h3><div class="fields">' +
      field('쉼표로 구분해서 입력', '<input name="units" value="' + esc(s.units.join(', ')) + '" placeholder="방문요양, 주야간보호">', 'wide') +
      '</div><h3>시작 잔액</h3><div class="fields">' +
      field('프로그램을 쓰기 시작한 날', '<input type="date" name="openingDate" value="' + esc(s.openingDate) + '">') +
      field('그날 아침 통장·현금 잔액 합계', '<input name="openingBalance" class="money" value="' + won(s.openingBalance) + '">') +
      '</div><div class="form-actions"><button class="btn primary" type="submit">저장</button></div></form>';

    html += '<form class="card form" id="rateForm"><h3>4대보험 요율 (근로자 부담분, %)</h3><p class="muted">2026년 기준값이 들어 있습니다. 해마다 1월(국민연금 상·하한은 7월)에 바뀌니 확인 후 고쳐 주세요.</p><div class="fields">' +
      field('국민연금', '<input name="pension" value="' + r.pension + '">') +
      field('연금 기준소득 하한(원)', '<input name="pensionMinBase" class="money" value="' + won(r.pensionMinBase) + '">') +
      field('연금 기준소득 상한(원)', '<input name="pensionMaxBase" class="money" value="' + won(r.pensionMaxBase) + '">') +
      field('건강보험', '<input name="health" value="' + r.health + '">') +
      field('장기요양 (건강보험료 대비 %)', '<input name="ltcRatio" value="' + r.ltcRatio + '">') +
      field('고용보험', '<input name="employment" value="' + r.employment + '">') +
      field('고용안정 (사업주만)', '<input name="employerEmploymentExtra" value="' + r.employerEmploymentExtra + '">') +
      field('산재보험 (사업주만)', '<input name="industrial" value="' + r.industrial + '">') +
      '</div><div class="form-actions"><button class="btn primary" type="submit">요율 저장</button></div></form>';

    html += '<div class="card"><h3>계정과목 (관·항·목)</h3><p class="muted">장기요양기관 재무·회계 규칙 별표를 바탕으로 기본 과목을 넣어 두었습니다. 기관에 맞게 추가하거나 숨길 수 있습니다. 이미 쓴 과목은 지우지 말고 숨기세요.</p>' +
      '<form id="accForm" class="fields compact">' + field('구분', '<select name="kind"><option value="in">수입</option><option value="out">지출</option></select>') +
      field('관', '<input name="gwan" required>') + field('항', '<input name="hang" required>') + field('목', '<input name="mok" required>') +
      '<div class="field"><span>&nbsp;</span><button class="btn" type="submit">과목 추가</button></div></form>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th>구분</th><th>관</th><th>항</th><th>목</th><th>사용</th></tr></thead><tbody>';
    s.accounts.forEach(function (a) {
      html += '<tr' + (a.active === false ? ' class="dim"' : '') + '><td><span class="tag ' + a.kind + '">' + (a.kind === 'in' ? '수입' : '지출') + '</span></td><td>' + esc(a.gwan) + '</td><td>' + esc(a.hang) + '</td><td>' + esc(a.mok) + '</td>' +
        '<td><input type="checkbox" class="acc-active" data-id="' + a.id + '"' + (a.active === false ? '' : ' checked') + '></td></tr>';
    });
    html += '</tbody></table></div></div>';

    html += '<div class="card"><h3>백업과 복원</h3><p>모든 자료는 <b>이 컴퓨터의 이 브라우저</b>에만 저장됩니다. 컴퓨터가 고장 나거나 브라우저 기록을 지우면 사라지니, <b>매주 한 번은 백업 파일을 내려받아</b> USB나 클라우드에 보관하세요.</p>' +
      '<div class="form-actions"><button class="btn primary" data-action="backup">백업 파일 내려받기</button>' +
      '<label class="btn">백업 파일로 복원<input type="file" id="restoreFile" accept=".json,application/json" hidden></label>' +
      '<button class="btn" data-action="sample">예시 자료 넣어보기</button>' +
      '<button class="btn danger-btn" data-action="reset">모든 자료 지우기</button></div></div>';
    return html;
  }
  PAGES.settings.after = function () {
    var of = document.getElementById('orgForm');
    of.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = formData(of), s = st();
      ['name', 'code', 'ceo', 'bizNo', 'address', 'phone'].forEach(function (k) { s.org[k] = d[k].trim(); });
      var units = d.units.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!units.length) units = ['기본'];
      if (units.indexOf('전체') >= 0) { toast('"전체"는 회계단위 이름으로 쓸 수 없어요.'); return; }
      s.units = units;
      if (s.ui.unit !== '전체' && units.indexOf(s.ui.unit) < 0) s.ui.unit = '전체';
      s.openingDate = d.openingDate; s.openingBalance = num(d.openingBalance);
      commit('기관 정보를 저장했습니다.');
    });
    var rf = document.getElementById('rateForm');
    rf.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = formData(rf);
      Object.keys(d).forEach(function (k) { st().rates[k] = num(d[k]); });
      commit('요율을 저장했습니다. 이미 만든 급여대장은 [직원 정보로 다시 계산]을 눌러야 바뀝니다.');
    });
    var af = document.getElementById('accForm');
    af.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = formData(af);
      d.id = S.uid('A'); d.active = true;
      // 같은 관·항 뒤에 끼워 넣기
      var list = st().accounts, idx = -1;
      list.forEach(function (a, i) { if (a.kind === d.kind && a.gwan === d.gwan) idx = i; });
      if (idx < 0) list.forEach(function (a, i) { if (a.kind === d.kind) idx = i; });
      list.splice(idx + 1, 0, d);
      commit('과목을 추가했습니다.');
    });
    document.querySelectorAll('.acc-active').forEach(function (cb) {
      cb.addEventListener('change', function () { S.account(cb.dataset.id).active = cb.checked; commit(); });
    });
    document.getElementById('restoreFile').addEventListener('change', function (e) {
      var file = e.target.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var data = JSON.parse(rd.result);
          if (!data || data.version !== 1 || !Array.isArray(data.transactions)) throw new Error('형식');
          if (!confirm('지금 자료를 모두 지우고 백업 파일 내용으로 바꿀까요?')) return;
          S.replace(data); render(); toast('복원했습니다.');
        } catch (err) { toast('올바른 돌봄장부 백업 파일이 아닙니다.'); }
      };
      rd.readAsText(file);
    });
  };

  // =====================================================
  // 예시 자료
  // =====================================================
  function loadSample() {
    var s = st(), y = year();
    s.org.name = s.org.name || '행복나눔 재가복지센터(예시)';
    s.units = ['방문요양', '주야간보호'];
    s.openingBalance = 15000000; s.openingDate = y + '-01-01';
    function acc(kind, mok) { return S.accountByMok(kind, mok).id; }
    var e1 = { id: S.uid('e'), name: '김요양', role: '요양보호사', unit: '방문요양', joinDate: (y - 1) + '-03-01', base: 2156880, taxableAllowance: 100000, nonTaxable: 200000, incomeTax: 21960, insured: { pension: true, health: true, employment: true } };
    var e2 = { id: S.uid('e'), name: '이복지', role: '사회복지사', unit: '주야간보호', joinDate: (y - 2) + '-07-01', base: 2600000, taxableAllowance: 150000, nonTaxable: 200000, incomeTax: 48650, insured: { pension: true, health: true, employment: true } };
    s.employees.push(e1, e2);
    var r1 = { id: S.uid('r'), name: '박어르신', grade: '3등급', ltcNo: 'L0000000001', rate: 15, unit: '방문요양', phone: '010-0000-0001' };
    var r2 = { id: S.uid('r'), name: '최어르신', grade: '4등급', ltcNo: 'L0000000002', rate: 9, unit: '주야간보호', phone: '010-0000-0002' };
    s.recipients.push(r1, r2);
    for (var m = 1; m <= 3; m++) {
      var mm = y + '-' + C.pad(m, 2);
      S.upsertTx({ date: mm + '-20', kind: 'in', unit: '방문요양', accountId: acc('in', '공단부담금 수입'), desc: m + '월 공단부담금', amount: 8200000 + m * 50000, party: '국민건강보험공단', method: '통장' });
      S.upsertTx({ date: mm + '-20', kind: 'in', unit: '주야간보호', accountId: acc('in', '공단부담금 수입'), desc: m + '월 공단부담금', amount: 6400000, party: '국민건강보험공단', method: '통장' });
      S.upsertTx({ date: mm + '-15', kind: 'out', unit: '주야간보호', accountId: acc('out', '급식비'), desc: m + '월 부식 구입', amount: 680000, party: '○○마트', method: '카드', evidence: '카드전표' });
      S.upsertTx({ date: mm + '-25', kind: 'out', unit: '방문요양', accountId: acc('out', '공공요금'), desc: m + '월 전기·통신요금', amount: 154000, party: '한국전력 외', method: 'CMS', evidence: '영수증' });
      S.upsertTx({ date: mm + '-05', kind: 'out', unit: '방문요양', accountId: acc('out', '임차료'), desc: m + '월 사무실 임차료', amount: 900000, party: '건물주', method: '통장', evidence: '세금계산서' });
      var pr = { id: S.uid('p'), month: mm, rows: [] };
      s.payrolls.push(pr);
      payMonth = mm;
      pr.rows = makePayRows(mm);
      postPayroll(pr);
      [r1, r2].forEach(function (r) {
        var tc = r === r1 ? 1250000 : 1480000;
        var c = { id: S.uid('c'), month: mm, recipientId: r.id, rate: r.rate, totalCost: tc, copay: C.calcCopay(tc, r.rate), nonCovered: r === r2 ? 120000 : 0, paid: m < 3, paidDate: m < 3 ? y + '-' + C.pad(m + 1, 2) + '-10' : '' };
        s.copays.push(c);
        if (c.paid) postCopay(c);
      });
    }
    var don = { id: S.uid('d'), date: y + '-02-14', donor: '정나눔', donorId: '1960-01-01', address: '', type: '현금', designated: false, amount: 300000, purpose: '어르신 생신잔치', unit: '주야간보호', receiptNo: y + '-001' };
    s.donations.push(don);
    S.upsertTx({ date: don.date, kind: 'in', unit: don.unit, accountId: acc('in', '비지정후원금'), desc: '후원금 (정나눔) - 어르신 생신잔치', amount: 300000, party: '정나눔', method: '통장', source: 'donation:' + don.id });
    var key1 = y + '|방문요양', key2 = y + '|주야간보호';
    s.budgets[key1] = {}; s.budgets[key2] = {};
    s.budgets[key1][acc('in', '공단부담금 수입')] = 100000000;
    s.budgets[key1][acc('in', '본인부담금 수입')] = 2300000;
    s.budgets[key1][acc('out', '급여')] = 32000000;
    s.budgets[key1][acc('out', '제수당')] = 3600000;
    s.budgets[key1][acc('out', '사회보험부담비용')] = 3500000;
    s.budgets[key1][acc('out', '임차료')] = 10800000;
    s.budgets[key1][acc('out', '공공요금')] = 1900000;
    s.budgets[key2][acc('in', '공단부담금 수입')] = 76800000;
    s.budgets[key2][acc('out', '급여')] = 38000000;
    s.budgets[key2][acc('out', '급식비')] = 8200000;
    payMonth = '';
    commit('예시 자료를 넣었습니다. 둘러보세요!');
  }

  // =====================================================
  // 버튼 처리
  // =====================================================
  var ACTIONS = {
    sample: function () {
      if (st().transactions.length && !confirm('지금 자료에 예시 자료를 더할까요?')) return;
      loadSample();
    },
    print: function () { window.print(); },
    'edit-tx': function (el) { editingTxId = el.dataset.id; render(); window.scrollTo(0, 0); },
    'cancel-edit': function () { editingTxId = null; render(); },
    'del-tx': function (el) {
      var t = st().transactions.find(function (x) { return x.id === el.dataset.id; });
      var msg = t && t.source ? '이 거래는 ' + sourceLabel(t.source) + '에서 자동으로 만든 것입니다. 그래도 지울까요?' : '이 거래를 지울까요?';
      if (!confirm(msg)) return;
      S.removeTx(el.dataset.id); commit('삭제했습니다.');
    },
    'print-voucher': function (el) { printVoucher(el.dataset.id); },
    'export-tx': function () {
      var rows = [['날짜', '구분', '관', '항', '목', '적요', '거래처', '금액', '결제수단', '증빙', '회계단위', '메모']];
      C.sortTx(txs()).forEach(function (t) {
        var a = S.account(t.accountId) || {};
        rows.push([t.date, t.kind === 'in' ? '수입' : '지출', a.gwan, a.hang, a.mok, t.desc, t.party, t.amount, t.method, t.evidence, t.unit, t.memo]);
      });
      downloadCSV('수입지출_' + unit() + '.csv', rows);
    },
    'cb-csv': function () {
      var L = PAGES.cashbook._last;
      var rows = [['날짜', '과목', '적요', '거래처', '수입', '지출', '잔액'], ['', '', '전기 이월', '', '', '', L.cb.opening]];
      L.cb.rows.forEach(function (r) { rows.push([r.tx.date, accName(r.tx.accountId), r.tx.desc, r.tx.party, r.income || '', r.expense || '', r.balance]); });
      rows.push(['', '', '합계', '', L.cb.income, L.cb.expense, L.cb.closing]);
      downloadCSV('현금출납부_' + L.label + '.csv', rows);
    },
    'report-csv': function () {
      var y = year(), r = yearRange(y), b = budgetFor(y, unit()), a = C.sumByAccount(txs(), r.from, r.to);
      var rows = [['구분', '수준', '과목', '예산액', '결산액', '차액', '집행률(%)']];
      ['in', 'out'].forEach(function (k) {
        C.budgetReport(st().accounts, k, b, a).rows.forEach(function (x) {
          rows.push([k === 'in' ? '세입' : '세출', { gwan: '관', hang: '항', mok: '목' }[x.level], x.name, x.budget, x.actual, x.diff, x.rate == null ? '' : x.rate]);
        });
      });
      downloadCSV(y + '_세입세출결산_' + unit() + '.csv', rows);
    },
    'ledger-pick': function (el) { ledgerAcc = el.dataset.id; render(); },
    'copy-budget': function () {
      if (unit() === '전체') { toast('회계단위를 먼저 골라 주세요.'); return; }
      var y = year(), prev = C.sumByAccount(txs(), (y - 1) + '-01-01', (y - 1) + '-12-31');
      if (!Object.keys(prev).length) { toast((y - 1) + '년 거래가 없습니다.'); return; }
      if (!confirm((y - 1) + '년 실제 수입·지출 금액으로 ' + y + '년 예산을 채울까요? (지금 입력한 예산은 덮어씁니다)')) return;
      st().budgets[y + '|' + unit()] = prev; commit('채웠습니다. 필요한 부분을 고쳐 주세요.');
    },
    'del-emp': function (el) {
      if (!confirm('직원을 목록에서 지울까요? (이미 만든 급여대장은 남습니다. 퇴사한 직원은 퇴사일만 넣는 것을 권합니다)')) return;
      st().employees = st().employees.filter(function (e) { return e.id !== el.dataset.id; }); commit();
    },
    'pay-make': function () {
      var rows = makePayRows(payMonth);
      if (!rows.length) { toast('이 달에 재직 중인 직원이 없습니다. 먼저 직원을 추가하세요.'); return; }
      st().payrolls.push({ id: S.uid('p'), month: payMonth, rows: rows }); commit('급여대장을 만들었습니다.');
    },
    'pay-recalc': function () {
      var pr = currentPayroll(); pr.rows = makePayRows(payMonth, pr.rows);
      commit('다시 계산했습니다.' + (pr.posted ? ' 장부에 반영하려면 [지출 장부에 다시 반영]을 누르세요.' : ''));
    },
    'pay-post': function () { postPayroll(currentPayroll()); commit('지출 장부에 반영했습니다.'); },
    'pay-del': function () {
      var pr = currentPayroll();
      if (!confirm(payMonth + ' 급여대장과, 장부에 반영된 급여 지출을 함께 지울까요?')) return;
      S.removeTxBySource('payroll:' + pr.id);
      st().payrolls = st().payrolls.filter(function (p) { return p !== pr; }); commit('삭제했습니다.');
    },
    'pay-csv': function () {
      var pr = currentPayroll();
      var head = ['이름', '기본급', '과세수당', '시간외 등', '비과세', '지급합계', '국민연금', '건강보험', '장기요양', '고용보험', '소득세', '지방소득세', '기타공제', '공제합계', '실지급액', '사업주부담'];
      var keys = ['base', 'taxableAllowance', 'overtime', 'nonTaxable', 'gross', 'pension', 'health', 'ltc', 'employment', 'incomeTax', 'localTax', 'otherDeduction', 'deductions', 'net', 'employerShare'];
      downloadCSV('급여대장_' + payMonth + '.csv', [head].concat(pr.rows.map(function (r) { return [r.name].concat(keys.map(function (k) { return r[k]; })); })));
    },
    'del-rec': function (el) {
      if (!confirm('수급자를 지울까요? (퇴소한 분은 [퇴소]에 체크하는 것을 권합니다)')) return;
      st().recipients = st().recipients.filter(function (r) { return r.id !== el.dataset.id; }); commit();
    },
    'copay-fill': function () {
      var added = 0;
      st().recipients.filter(function (r) { return !r.left; }).forEach(function (r) {
        if (st().copays.some(function (c) { return c.month === copayMonth && c.recipientId === r.id; })) return;
        st().copays.push({ id: S.uid('c'), month: copayMonth, recipientId: r.id, rate: r.rate, totalCost: 0, copay: 0, nonCovered: 0, paid: false, paidDate: '' });
        added++;
      });
      commit(added ? added + '명을 불러왔습니다. 급여비용 총액을 입력하세요.' : '새로 불러올 수급자가 없습니다.');
    },
    'del-copay': function (el) {
      if (!confirm('이 줄을 지울까요? 입금 처리된 금액도 수입 장부에서 빠집니다.')) return;
      S.removeTxBySource('copay:' + el.dataset.id);
      st().copays = st().copays.filter(function (c) { return c.id !== el.dataset.id; }); commit();
    },
    'nhis-post': function () {
      var date = prompt('공단부담금이 들어온 날짜를 입력하세요 (예: ' + today() + ')', today());
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      var byUnit = {};
      st().copays.filter(function (c) { return c.month === copayMonth; }).forEach(function (c) {
        var r = st().recipients.find(function (x) { return x.id === c.recipientId; }) || {};
        var u = r.unit || st().units[0];
        byUnit[u] = (byUnit[u] || 0) + num(c.totalCost) - num(c.copay);
      });
      var acc = S.accountByMok('in', '공단부담금 수입');
      Object.keys(byUnit).forEach(function (u) {
        var src = 'nhis:' + copayMonth + ':' + u;
        S.removeTxBySource(src);
        if (byUnit[u] > 0) S.upsertTx({ date: date, kind: 'in', unit: u, accountId: acc.id, desc: copayMonth.replace('-', '년 ') + '월 공단부담금', amount: byUnit[u], party: '국민건강보험공단', method: '통장', source: src });
      });
      commit('공단부담금을 수입 장부에 넣었습니다.');
    },
    'don-csv': function () {
      var y = String(year());
      var rows = [['영수증번호', '날짜', '후원자', '생년월일/사업자번호', '주소', '종류', '지정', '용도', '금액']];
      st().donations.filter(function (d) { return d.date.slice(0, 4) === y; }).forEach(function (d) {
        rows.push([d.receiptNo || '미발급', d.date, d.donor, d.donorId, d.address, d.type, d.designated ? '지정' : '비지정', d.purpose, d.amount]);
      });
      downloadCSV(y + '_후원금_발급대장.csv', rows);
    },
    'don-receipt': function (el) { printReceipt(el.dataset.id); },
    'del-don': function (el) {
      if (!confirm('이 후원금 기록을 지울까요? 수입 장부에서도 빠집니다.')) return;
      S.removeTxBySource('donation:' + el.dataset.id);
      st().donations = st().donations.filter(function (d) { return d.id !== el.dataset.id; }); commit();
    },
    backup: function () {
      download('돌봄장부_백업_' + today() + '.json', JSON.stringify(st(), null, 1), 'application/json');
      st().lastBackup = today(); S.save(); render();
    },
    reset: function () {
      if (!confirm('정말 모든 자료를 지울까요? 되돌릴 수 없습니다. 먼저 백업을 받으세요.')) return;
      if (prompt('확인을 위해 "삭제"라고 입력하세요') !== '삭제') return;
      S.reset(); render(); toast('모두 지웠습니다.');
    }
  };

  // ---------- 시작 ----------
  document.addEventListener('DOMContentLoaded', function () {
    S.load();
    $main = document.getElementById('main');
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-action]');
      if (!el) return;
      e.preventDefault();
      var fn = ACTIONS[el.dataset.action];
      if (fn) fn(el);
    });
    // 금액 입력칸: 쉼표 자동
    document.addEventListener('input', function (e) {
      if (!e.target.classList.contains('money')) return;
      var v = e.target.value.replace(/[^\d-]/g, '');
      e.target.value = v ? won(v) : '';
    });
    document.getElementById('yearSel').addEventListener('change', function (e) { st().ui.year = Number(e.target.value); commit(); });
    document.getElementById('unitSel').addEventListener('change', function (e) { st().ui.unit = e.target.value; commit(); });
    document.getElementById('menuBtn').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
    window.addEventListener('hashchange', function () { editingTxId = null; document.body.classList.remove('nav-open'); render(); window.scrollTo(0, 0); });
    render();
    var lb = st().lastBackup;
    if (st().transactions.length && (!lb || (new Date(today()) - new Date(lb)) / 86400000 >= 7)) {
      setTimeout(function () { toast('백업한 지 7일이 넘었어요. [설정·백업]에서 백업 파일을 내려받아 주세요.'); }, 800);
    }
  });
})();
