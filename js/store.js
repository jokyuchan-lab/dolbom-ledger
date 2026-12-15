/*
 * 돌봄장부 - 데이터 저장소
 * 모든 자료는 이 컴퓨터의 브라우저(localStorage)에 저장됩니다.
 * [설정 > 백업]에서 파일로 내려받아 보관하세요.
 */
(function (root) {
  'use strict';
  var KEY = 'dolbom-ledger-v1';
  var Core = root.Core;

  function uid(prefix) {
    return (prefix || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function blank() {
    var year = new Date().getFullYear();
    return {
      version: 1,
      org: { name: '', code: '', ceo: '', bizNo: '', address: '', phone: '' },
      units: ['방문요양'],
      accounts: Core.defaultAccounts(),
      rates: JSON.parse(JSON.stringify(Core.DEFAULT_RATES)),
      openingBalance: 0,
      openingDate: year + '-01-01',
      transactions: [],
      budgets: {},          // "연도|회계단위" -> { accountId: 금액 }
      employees: [],
      payrolls: [],         // { id, month, unit, rows:[{empId, ...calcPay}], posted }
      recipients: [],
      copays: [],           // { id, month, recipientId, totalCost, copay, nonCovered, paid, paidDate }
      donations: [],
      seq: 0,
      ui: { year: year, unit: '전체' }
    };
  }

  function migrate(s) {
    var b = blank();
    Object.keys(b).forEach(function (k) { if (s[k] === undefined) s[k] = b[k]; });
    Object.keys(b.rates).forEach(function (k) { if (s.rates[k] === undefined) s.rates[k] = b.rates[k]; });
    if (!s.ui) s.ui = b.ui;
    return s;
  }

  var state;
  function load() {
    try {
      var raw = root.localStorage.getItem(KEY);
      state = raw ? migrate(JSON.parse(raw)) : blank();
    } catch (e) {
      console.error(e);
      state = blank();
    }
    return state;
  }
  function save() {
    root.localStorage.setItem(KEY, JSON.stringify(state));
  }
  function get() { return state; }
  function replace(s) { state = migrate(s); save(); }
  function reset() { state = blank(); save(); }

  function nextSeq() { state.seq = (state.seq || 0) + 1; return state.seq; }

  // 거래(수입·지출) 추가/수정. source가 같은 자동 거래는 교체합니다.
  function upsertTx(tx) {
    if (!tx.id) { tx.id = uid('t'); tx.seq = nextSeq(); state.transactions.push(tx); }
    else {
      var i = state.transactions.findIndex(function (t) { return t.id === tx.id; });
      if (i >= 0) state.transactions[i] = Object.assign(state.transactions[i], tx);
      else { tx.seq = nextSeq(); state.transactions.push(tx); }
    }
    return tx;
  }
  function removeTx(id) {
    state.transactions = state.transactions.filter(function (t) { return t.id !== id; });
  }
  function removeTxBySource(source) {
    state.transactions = state.transactions.filter(function (t) { return t.source !== source; });
  }
  function account(id) {
    return state.accounts.find(function (a) { return a.id === id; });
  }
  function accountByMok(kind, mok) {
    return state.accounts.find(function (a) { return a.kind === kind && a.mok === mok; });
  }

  root.Store = {
    load: load, save: save, get: get, replace: replace, reset: reset, uid: uid,
    upsertTx: upsertTx, removeTx: removeTx, removeTxBySource: removeTxBySource,
    account: account, accountByMok: accountByMok, blank: blank, KEY: KEY
  };
})(this);
