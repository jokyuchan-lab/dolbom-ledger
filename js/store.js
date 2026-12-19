/*
 * 데이터 저장소 - 모든 자료는 이 컴퓨터의 브라우저(localStorage)에 저장됩니다.
 */
(function (root) {
  'use strict';
  var KEY = 'center-acnt-v2';
  var Core = root.Core;

  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function blank() {
    return {
      version: 2,
      company: {
        name: '세종우리노인복지센터', bizNo: '', ltcNo: '', ceo: '', ceoRrn: '', ceoPhone: '', tel: '', fax: '', email: '',
        ratioMode: '서비스 균등', mgmtNo: '', capacity: '', current: '', zip: '', address: '', address2: '',
        bank: '', account: '', holder: '', minWage: 10700, seal: '', acct1: '', acct2: '', incomeOfficer: '', expenseOfficer: '', programName: '우리센터 회계관리'
      },
      rates: JSON.parse(JSON.stringify(Core.DEFAULT_RATES)),
      bankbooks: [],     // 계좌 관리
      bankTx: [],        // 은행 거래 내역 (엑셀 업로드)
      bookTx: [],        // 장부 거래 내역
      similarity: [],    // 유사세목 {id, kind, semok, keywords[]}
      closes: {},        // 마감 {'YYYY-MM': {centerAt, adminAt}}
      receiptsClosed: {},// 영수증 마감 {'YYYY-MM': date}
      budgets: {},       // '연도|서비스' -> {status, rows: {세목: [{item, total, unit, qty, months, fund}]}}
      employees: [],
      payrolls: {},      // 'YYYY-MM' -> { closed, rows: { empId: { work:{}, manual:{} } } }
      insReq: [],        // 사대보험 신청(신고)이력
      sevReq: [],        // 퇴직금 신청(정산)이력
      rPapers: [],       // 상태변화기록지
      recipients: [],
      services: [],      // 공단 청구상세(서비스 제공 기록)
      plans: [],         // 일정계획 업로드
      claims: [],        // 청구내역 업로드
      copay: {},         // 'YYYY-MM' -> { recipientId: {...} }
      laborContracts: {},// 연도 -> 설정
      memos: [],
      lastBackup: '',
      seq: 0,
      ui: { year: new Date().getFullYear() }
    };
  }

  function migrate(s) {
    var b = blank();
    Object.keys(b).forEach(function (k) { if (s[k] === undefined) s[k] = b[k]; });
    Object.keys(b.company).forEach(function (k) { if (s.company[k] === undefined) s.company[k] = b.company[k]; });
    Object.keys(b.rates).forEach(function (k) { if (s.rates[k] === undefined) s.rates[k] = b.rates[k]; });
    return s;
  }

  var state;
  function load() {
    try { var raw = root.localStorage.getItem(KEY); state = raw ? migrate(JSON.parse(raw)) : blank(); }
    catch (e) { console.error(e); state = blank(); }
    return state;
  }
  var listeners = [];
  function onSave(fn) { listeners.push(fn); }
  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { alert('저장 공간이 부족합니다. [업체 정보 > 백업]으로 자료를 내려받은 뒤 오래된 업로드 자료를 지워 주세요.'); throw e; }
    listeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
  }
  function get() { return state; }
  function replace(s) { state = migrate(s); save(); }
  function reset() { state = blank(); save(); }
  function nextSeq() { state.seq = (state.seq || 0) + 1; return state.seq; }

  function addBookTx(tx) {
    tx.id = tx.id || uid('b'); tx.seq = tx.seq || nextSeq();
    state.bookTx.push(tx); return tx;
  }
  function removeBookTxBySource(src) {
    state.bookTx = state.bookTx.filter(function (t) { return t.source !== src; });
  }
  function byId(list, id) { return (state[list] || []).find(function (x) { return x.id === id; }); }

  root.Store = { load: load, save: save, get: get, replace: replace, reset: reset, uid: uid, blank: blank, addBookTx: addBookTx, removeBookTxBySource: removeBookTxBySource, byId: byId, nextSeq: nextSeq, onSave: onSave, KEY: KEY };
})(this);
