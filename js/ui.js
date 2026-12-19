/*
 * 화면 공통: 메뉴, 화면 이동, 작은 도구들
 */
(function (root) {
  'use strict';
  var C = root.Core, S = root.Store;

  var MENU = [
    { title: '업체 정보', items: [['company/info', '업체 정보'], ['company/import', '실버원 자료 가져오기'], ['company/backup', '백업·복원']] },
    { title: '직원 관리', items: [['employee/list', '직원 관리'], ['employee/sadeaList', '사대보험 신청이력'], ['employee/sadeaStat', '사대보험 가입현황'], ['employee/toejig', '퇴직금 신청이력'], ['employee/rPaper', '상태변화기록지']] },
    { title: '급여 관리', items: [['salary/hourly', '급여 관리'], ['salary/payroll', '급여 대장'], ['salary/ratio', '인건비 비율']] },
    { title: '급여 관리(월급)', items: [['salary/monthly', '급여 관리'], ['salary/smpayroll', '급여 대장'], ['salary/ratio', '인건비 비율']] },
    { title: '수급자 관리', href: 'recipient/list' },
    { title: '일정 관리', items: [['schedule/list', '일정관리'], ['schedule/payFee', '본인부담금 수납'], ['schedule/editFee', '본인부담금 수정'], ['schedule/emplist', '요양사 근무현황']] },
    { title: '회계', items: [['acnt/transInfo', '전체 내역'], ['acnt/book', '장부 내역'], ['acnt/bankbook', '계좌 관리'], ['acnt/simIn', '유사세목(세입) 설정'], ['acnt/simOut', '유사세목(세출) 설정'], ['acnt/guess', '세목 추천·비교'], ['acnt/hope', '희망이음 입력표'], ['acnt/close', '마감 관리'], ['acnt/output', '장부 출력'], ['acnt/trialTotals', '합계시산표'], ['acnt/trialYear', '연별시산표'], ['acnt/budget', '예산관리']] },
    { title: '커뮤니티', items: [['community/labor', '근로계약서'], ['community/memo', '메모장']] }
  ];

  var pages = {};
  function page(route, def) { pages[route] = def; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function st() { return S.get(); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + C.pad(d.getMonth() + 1) + '-' + C.pad(d.getDate()); }
  function thisMonth() { return today().slice(0, 7); }
  function monthEnd(m) { var y = Number(m.slice(0, 4)), mm = Number(m.slice(5, 7)); return m + '-' + C.pad(new Date(y, mm, 0).getDate()); }
  function opts(list, sel, placeholder) {
    var h = placeholder !== undefined ? '<option value="">' + esc(placeholder) + '</option>' : '';
    return h + list.map(function (x) {
      var v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x;
      return '<option value="' + esc(v) + '"' + (String(v) === String(sel == null ? '' : sel) ? ' selected' : '') + '>' + esc(t) + '</option>';
    }).join('');
  }
  function yearOpts(sel) {
    var y = new Date().getFullYear() + 1, a = [];
    for (var i = y; i >= y - 9; i--) a.push([i, i + ' 년']);
    return opts(a, sel);
  }
  function monthOpts(sel) {
    var a = []; for (var i = 1; i <= 12; i++) a.push([i, i + ' 월']); return opts(a, sel);
  }
  function semokOpts(kind, sel, placeholder) {
    var h = placeholder ? '<option value="">' + esc(placeholder) + '</option>' : '';
    var list = kind ? [kind] : ['in', 'out'];
    list.forEach(function (k) {
      h += '<option value="0' + k + '"' + (sel === '0' + k ? ' selected' : '') + '>' + (k === 'in' ? '수입미정' : '지출미정') + '</option>';
      var last = null;
      C.semoks(k).forEach(function (s) {
        if (s.gwanName !== last) { if (last !== null) h += '</optgroup>'; h += '<optgroup label="' + esc(s.gwanName) + '">'; last = s.gwanName; }
        h += '<option value="' + s.code + '"' + (s.code === sel ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      });
      if (last !== null) h += '</optgroup>';
    });
    return h;
  }
  function semokName(code) {
    if (!code || code === '0in') return '수입미정';
    if (code === '0out') return '지출미정';
    var i = C.semokInfo(code); return i ? i.name : code;
  }
  function bankbookOpts(sel, all) {
    return (all ? '<option value="">' + esc(all) + '</option>' : '') + st().bankbooks.map(function (b) {
      return '<option value="' + b.id + '"' + (b.id === sel ? ' selected' : '') + '>' + esc(b.alias + ' (' + b.number + ')') + '</option>';
    }).join('');
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('show'); }, 2500);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(name, rows) { download(name, '﻿' + C.toCSV(rows), 'text/csv;charset=utf-8'); }
  function formData(form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value;
    });
    return o;
  }
  function commit(msg) { S.save(); render(); if (msg) toast(msg); }
  function title(t, sub, extra) {
    return '<div class="page-title"><h2>' + t + (sub ? ' <small>' + sub + '</small>' : '') + '</h2>' + (extra || '') + '</div>';
  }
  function side(group) {
    var g = MENU.find(function (m) { return m.title === group; });
    if (!g || !g.items) return '';
    var r = route();
    return '<div class="side no-print"><div class="side-head">' + esc(group === '회계' ? '회계관리' : group) + '</div>' +
      g.items.map(function (it) { return '<a href="#' + it[0] + '"' + (it[0] === r ? ' class="on"' : '') + '>' + esc(it[1]) + '</a>'; }).join('') + '</div>';
  }
  function withSide(group, html) { return '<div class="with-side">' + side(group) + '<div class="side-body">' + html + '</div></div>'; }
  function printWin(titleText, bodyHtml, landscape) {
    var w = window.open('', '_blank');
    if (!w) { toast('팝업이 막혀 있습니다. 브라우저 주소창 오른쪽에서 팝업을 허용해 주세요.'); return; }
    w.document.write('<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(titleText) + '</title>' +
      '<style>@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:12mm}body{font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#000;font-size:12px}' +
      'h1{text-align:center;font-size:22px;letter-spacing:6px;margin:6px 0 12px}table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #000;padding:4px 6px}th{background:#eee}' +
      '.r{text-align:right}.c{text-align:center}.b{font-weight:bold}.sign{float:right;width:auto}.sign td{width:70px;height:50px}.sign th{width:70px}.clear{clear:both}.pb{page-break-after:always}' +
      '.lv-gwan td{font-weight:bold;background:#f3f3f3}.lv-hang td:first-child{padding-left:14px}.lv-mok td:first-child{padding-left:28px}.cover{text-align:center;padding-top:200px}.cover h1{font-size:34px}</style></head><body>' +
      bodyHtml + '<script>window.onload=function(){window.print()}<\/script></body></html>');
    w.document.close();
  }
  function signBox(labels) {
    labels = labels || ['담당', '시설장'];
    return '<table class="sign"><tr><th rowspan="2" style="width:22px">결<br>재</th>' + labels.map(function (l) { return '<th>' + l + '</th>'; }).join('') + '</tr><tr>' + labels.map(function () { return '<td></td>'; }).join('') + '</tr></table><div class="clear"></div>';
  }
  function route() { var r = (location.hash || '#home').slice(1).split('?')[0]; return pages[r] ? r : 'home'; }
  function param(k) { var q = (location.hash.split('?')[1] || ''); var m = q.match(new RegExp('(?:^|&)' + k + '=([^&]*)')); return m ? decodeURIComponent(m[1]) : ''; }

  function renderNav() {
    var c = st().company, r = route();
    document.getElementById('centerName').textContent = c.name || '센터명을 [업체 정보]에서 입력하세요';
    document.getElementById('brandName').textContent = c.programName || '우리센터 회계관리';
    document.getElementById('brandSub').textContent = (c.name || '') + ' 업무관리프로그램';
    var nav = MENU.map(function (m) {
      var on = m.href ? m.href === r : m.items.some(function (it) { return it[0] === r; });
      if (m.href) return '<li class="' + (on ? 'on' : '') + '"><a href="#' + m.href + '">' + esc(m.title) + '</a></li>';
      return '<li class="dd' + (on ? ' on' : '') + '"><a href="#' + m.items[0][0] + '" class="dd-t">' + esc(m.title) + ' <span class="caret"></span></a><ul>' +
        m.items.map(function (it) { return '<li><a href="#' + it[0] + '">' + esc(it[1]) + '</a></li>'; }).join('') + '</ul></li>';
    }).join('');
    document.getElementById('mainNav').innerHTML = nav;
  }

  function render() {
    renderNav();
    var r = route(), p = pages[r];
    var main = document.getElementById('main');
    main.innerHTML = p.render();
    if (p.after) p.after(main);
    document.title = (p.title || '') + ' - ' + (st().company.programName || '회계관리');
  }

  // data-act="이름" 버튼 → ACT[이름](요소)
  var ACT = {};
  function act(name, fn) { ACT[name] = fn; }

  root.UI = {
    MENU: MENU, page: page, pages: pages, act: act, ACT: ACT, render: render, route: route, param: param,
    esc: esc, st: st, today: today, thisMonth: thisMonth, monthEnd: monthEnd, opts: opts, yearOpts: yearOpts, monthOpts: monthOpts,
    semokOpts: semokOpts, semokName: semokName, bankbookOpts: bankbookOpts, toast: toast, download: download, csv: csv, formData: formData,
    commit: commit, title: title, withSide: withSide, printWin: printWin, signBox: signBox
  };
})(this);
