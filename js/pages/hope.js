/*
 * 희망이음 입력표: 장부를 희망이음 결의서 화면과 같은 묶음·같은 칸 순서로 보여 준다.
 * 희망이음에는 프로그램이 직접 보낼 수 없어서(복지부 인증 표준연계모듈 필요) 보고 옮겨 적는 용도.
 */
(function () {
  'use strict';
  var C = window.Core, S = window.Store, U = window.UI;
  var esc = U.esc, won = C.won, st = U.st;

  function lastMonth() { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + C.pad(d.getMonth() + 1); }
  var F = { month: lastMonth(), bb: '', show: 'all' };

  // 통장 → 희망이음 사업 (2026 희망이음: 00 주간보호, 01 방문요양)
  function biz(bb) {
    var m = (st().company.hopeBiz || {}), k = bb ? (bb.srv || '') : '';
    if (m[bb && bb.id]) return m[bb.id];
    if (/방문/.test(k) || /방문/.test(bb ? bb.alias : '')) return '01 방문요양';
    return '00 주간보호';
  }
  function bbOf(id) { return st().bankbooks.find(function (b) { return b.id === id; }) || { alias: '', id: '' }; }

  function build() {
    var s = st(), from = F.month + '-01', to = U.monthEnd(F.month);
    var model = C.trainHope(s.bookTx);
    var vs = C.hopeVouchers(s.bookTx, from, to).filter(function (v) { return !F.bb || v.bankbookId === F.bb; });
    vs.forEach(function (v) {
      v.rows = [];
      v.lines.forEach(function (t) {
        var open = !t.semok || t.semok.charAt(0) === '0', gs = t.guess;
        if (!open) { v.rows.push({ t: t, amount: t.amount, g: C.guessHope(model, t) }); return; }
        // 세목 미정: 앱이 붙인 추천 세목이 있으면 그것으로 (주황색 = 확인 필요)
        if (gs && gs.split) {
          gs.split.forEach(function (x) { v.rows.push({ t: t, amount: x.amount, g: { semok: U.semokName(x.semok), contra: '', sure: false }, rec: true }); });
        } else if (gs && gs.semok) {
          var g = C.guessHope(model, Object.assign({}, t, { semok: gs.semok, hope: null })); g.sure = false;
          v.rows.push({ t: t, amount: t.amount, g: g, rec: true });
        } else v.rows.push({ t: t, amount: t.amount, g: { semok: '', contra: '', sure: false }, open: true });
      });
      v.open = v.rows.filter(function (r) { return r.open; }).length;
      v.weak = v.rows.filter(function (r) { return !r.open && !r.g.sure; }).length;
      v.rec = v.rows.filter(function (r) { return r.rec; }).length;
      v.ssis = v.kind === 'out' && v.rows.every(function (r) { return r.g.by === 'ssis'; });
      v.done = !!(s.hopeDone || {})[v.key];
    });
    return vs;
  }

  function voucherHtml(v, no) {
    var bb = bbOf(v.bankbookId), kind = v.kind === 'in' ? '수입결의서' : '지출결의서';
    var h = '<div class="panel hope-v' + (v.done ? ' done' : '') + '"><div class="panel-h">' +
      '<label class="no-print" style="float:right;font-weight:normal"><input type="checkbox" data-hope-done="' + esc(v.key) + '"' + (v.done ? ' checked' : '') + '> 희망이음에 입력함</label>' +
      '<b>' + no + '. ' + v.date + '</b> · 사업 ' + esc(biz(bb)) + ' · ' + kind + ' · ' + v.lines.length + '건 · <b>' + won(v.total) + '원</b>' +
      (v.ssis ? ' <span class="tag-ok">희망이음에 있음</span>' : '') +
      (v.open ? ' <span class="tag tag-bad">세목 미정 ' + v.open + '</span>' : '') +
      (v.rec ? ' <span class="tag">실버원 세목 전 추천 ' + v.rec + '</span>' : '') + '</div>' +
      '<table class="grid"><thead><tr><th>번호</th><th>예산계정(세)</th><th>결제수단</th><th>계좌</th><th>적요</th><th>금액</th>' + (v.kind === 'out' ? '<th>상대계정</th>' : '') + '<th>자금원천</th></tr></thead><tbody>';
    v.rows.forEach(function (r, i) {
      var t = r.t, cls = r.open ? ' class="bad"' : (!r.g.sure ? ' class="weak"' : '');
      h += '<tr><td class="c">' + (i + 1) + '</td>' +
        '<td' + cls + '>' + (r.open ? '세목 미정' : esc(r.g.semok) + (r.rec ? ' <small>(추천)</small>' : '')) + '</td>' +
        '<td class="c">예금</td><td>' + esc(bb.alias) + '</td><td>' + esc(t.desc) + '</td><td class="r">' + won(r.amount) + '</td>' +
        (v.kind === 'out' ? '<td' + (r.open ? '' : cls) + '>' + (r.open ? '' : esc(r.g.contra)) + '</td>' : '') +
        '<td class="c">' + esc(t.fund || '수익사업') + '</td></tr>';
    });
    return h + '<tr class="total"><td colspan="5" class="c">합계</td><td class="r">' + won(v.total) + '</td>' + (v.kind === 'out' ? '<td></td>' : '') + '<td></td></tr></tbody></table></div>';
  }

  U.page('acnt/hope', {
    title: '희망이음 입력표',
    render: function () {
      var s = st(), vs = build();
      var shown = vs.filter(function (v) { return F.show === 'all' || (F.show === 'todo' ? !v.done : v.open || v.weak); });
      var lines = 0, open = 0, weak = 0, done = 0, outN = 0, sync = s.hopeSync;
      var trN = s.bookTx.filter(function (t) { return t.date.slice(0, 7) === F.month && (!F.bb || t.bankbookId === F.bb) && C.isTransfer(t); }).length;
      vs.forEach(function (v) { lines += v.lines.length; open += v.open; weak += v.weak; if (v.done) done++; if (v.kind === 'out') outN++; });
      var h = U.title('희망이음 입력표') +
        '<div class="panel notice no-print"><div class="panel-h">쓰는 법</div><ol>' +
        '<li>희망이음 › 회계관리 › 회계처리 › <b>결의서관리</b>에서 [신규]를 누르고, 아래 결의서 한 장씩 그대로 옮겨 적습니다.</li>' +
        '<li>결의일자·사업·결의유형은 제목 줄에, 결의내역 칸은 표에 희망이음 화면과 같은 순서로 있습니다.</li>' +
        '<li>다 넣은 결의서는 오른쪽 [희망이음에 입력함]을 체크해 두면 다음에 헷갈리지 않습니다.</li></ol>' +
        '<p class="hint"><span class="weak">주황색</span> 칸은 앱이 짐작한 값이라 한 번 확인하세요. 장부 세목이 아직 없는 거래는 [세목 추천·비교]의 추천 세목으로 채우고 <small>(추천)</small>을 붙였습니다. 케어포 수납대장으로 나눈 입금은 본인부담금·식재료비 두 줄로 나옵니다. <span class="bad">세목 미정</span> 줄은 추천도 없어 장부에서 세목을 정해야 합니다.</p></div>' +
        '<div class="bar no-print">월 <input type="month" id="hpMonth" value="' + esc(F.month) + '"> 계좌 <select id="hpBb">' + U.bankbookOpts(F.bb, '전체 계좌') + '</select> ' +
        '<select id="hpShow">' + U.opts([['all', '모든 결의서'], ['todo', '아직 입력 안 한 것'], ['check', '확인할 칸이 있는 것']], F.show) + '</select> ' +
        '<button class="btn btn-primary" data-act="hp-print">인쇄</button> <button class="btn btn-default" data-act="hp-csv">엑셀(CSV)</button> <button class="btn btn-default" data-act="hp-test">정확도 시험</button></div>' +
        '<table class="grid sum"><tbody><tr><th>결의서</th><td class="r">' + vs.length + '장 (지출 ' + outN + ' / 수입 ' + (vs.length - outN) + ')</td><th>줄</th><td class="r">' + lines + '줄</td>' +
        '<th>입력함</th><td class="r">' + done + '장</td><th>세목 미정</th><td class="r">' + open + '줄</td><th>확인할 칸</th><td class="r">' + weak + '줄</td></tr></tbody></table>' +
        (trN ? '<p class="hint">통장 사이 이체 ' + trN + '줄은 우리 돈을 옮긴 것이라 희망이음 결의서에 넣지 않아 뺐습니다.</p>' : '') +
        '<p class="hint no-print">희망이음 자료로 배운 지출: ' + (sync ? sync.matched + '줄 (' + esc(sync.from) + ' ~ ' + esc(sync.to) + ', ' + esc(sync.at) + ' 가져옴)' : '아직 없음. Claude가 희망이음 [세출계정대 세입내역]을 읽어 넣어 줍니다.') + '</p>';
      if (hpTest) h += '<p class="hint no-print">정확도 시험(' + esc(hpTest.at) + '): 희망이음과 맞춘 지출 ' + hpTest.n + '줄을 한 달씩 맞혀 보니 세목 ' + pct(hpTest.semok, hpTest.n) + ', 상대계정 ' + pct(hpTest.contra, hpTest.n) + ', 둘 다 ' + pct(hpTest.both, hpTest.n) + ' 맞음. 주황색이 아닌 칸은 ' + pct(hpTest.sureOk, hpTest.sure) + ' 맞음.</p>';
      if (!shown.length) h += '<p class="hint" style="padding:24px;text-align:center">' + (vs.length ? '해당하는 결의서가 없습니다.' : esc(F.month) + ' 장부가 없습니다.') + '</p>';
      shown.forEach(function (v) { h += voucherHtml(v, vs.indexOf(v) + 1); });
      return U.withSide('회계', h);
    },
    after: function (root) {
      root.querySelector('#hpMonth').addEventListener('change', function (e) { if (e.target.value) { F.month = e.target.value; U.render(); } });
      root.querySelector('#hpBb').addEventListener('change', function (e) { F.bb = e.target.value; U.render(); });
      root.querySelector('#hpShow').addEventListener('change', function (e) { F.show = e.target.value; U.render(); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-hope-done]'), function (el) {
        el.addEventListener('change', function () {
          var s = st(); s.hopeDone = s.hopeDone || {};
          if (el.checked) s.hopeDone[el.getAttribute('data-hope-done')] = U.today(); else delete s.hopeDone[el.getAttribute('data-hope-done')];
          U.commit();
        });
      });
    }
  });
  var hpTest = null;
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 + '%' : '-'; }
  U.act('hp-test', function () {
    U.toast('시험 중입니다.');
    setTimeout(function () { hpTest = C.backtestHope(st().bookTx, ''); hpTest.at = U.today(); U.render(); }, 50);
  });
  U.act('hp-print', function () {
    var vs = build(), body = '<h1>희망이음 입력표</h1><p class="c">' + esc(F.month) + ' · 결의서 ' + vs.length + '장</p>';
    vs.forEach(function (v, i) {
      var div = document.createElement('div'); div.innerHTML = voucherHtml(v, i + 1);
      Array.prototype.forEach.call(div.querySelectorAll('label,.tag-ok'), function (x) { x.remove(); });
      body += '<div style="break-inside:avoid;margin-top:10px"><p>' + div.querySelector('.panel-h').innerHTML + '</p>' + div.querySelector('table').outerHTML + '</div>';
    });
    U.printWin('희망이음 입력표 ' + F.month, body, true);
  });
  U.act('hp-csv', function () {
    var rows = [['결의서', '결의일자', '사업', '결의유형', '번호', '예산계정(세)', '결제수단', '계좌', '적요', '금액', '상대계정', '자금원천', '확인']];
    build().forEach(function (v, i) {
      var bb = bbOf(v.bankbookId);
      v.rows.forEach(function (r, j) {
        rows.push([i + 1, v.date, biz(bb), v.kind === 'in' ? '수입결의서' : '지출결의서', j + 1, r.open ? '세목 미정' : r.g.semok, '예금', bb.alias, r.t.desc, r.amount, v.kind === 'out' && !r.open ? r.g.contra : '', r.t.fund || '수익사업', r.open ? '세목 먼저 정하기' : r.rec ? '추천 세목(확인)' : (r.g.sure ? '' : '확인')]);
      });
    });
    U.csv('희망이음입력표_' + F.month + '.csv', rows);
  });

  // ---------- 희망이음 [세출계정대 세입내역] 넘겨받기 ----------
  // 희망이음 창에서 이 창을 열고 { type:'ssis-hope', id, from, to, rows:[{date,semok,contra,amount,fund,desc}] } 를 보낸다.
  var lastId = null;
  window.addEventListener('message', function (e) {
    if (e.origin !== 'https://ces.ssis.go.kr') return;
    var d = e.data; if (!d || d.type !== 'ssis-hope' || !Array.isArray(d.rows)) return;
    if (d.id && d.id === lastId) { try { e.source.postMessage({ type: 'ssis-hope-ack', got: 'again' }, e.origin); } catch (err) { /* 무시 */ } return; }
    lastId = d.id;
    var s = st(), from = C.normDate(d.from), to = C.normDate(d.to);
    var rows = d.rows.map(function (r) { return { date: C.normDate(r.date), semok: String(r.semok || '').trim(), contra: String(r.contra || '').trim(), amount: C.num(r.amount), desc: String(r.desc || '') }; })
      .filter(function (r) { return r.date && r.amount && r.semok; });
    // 같은 기간에 예전에 맞춘 값은 지우고 새로 맞춘다
    s.bookTx.forEach(function (t) { if (t.hope && t.hope.src === 'ssis' && t.date >= from && t.date <= to) delete t.hope; });
    var m = C.matchHope(s.bookTx, rows);
    s.hopeSync = { from: from, to: to, n: m.n, matched: m.matched, at: U.today() };
    S.save(); U.toast('희망이음 지출 ' + m.n + '줄 중 ' + m.matched + '줄을 장부와 맞췄습니다.'); U.render();
    try { e.source.postMessage({ type: 'ssis-hope-ack', got: m.n, matched: m.matched }, e.origin); } catch (err) { /* 무시 */ }
  });
})();
