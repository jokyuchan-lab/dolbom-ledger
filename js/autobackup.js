/*
 * 자동 백업 (구글 드라이브 등 동기화 폴더)
 *
 * 원장님이 고른 폴더(예: 구글 드라이브 > 내 드라이브 > 우리센터회계)에
 * 자료가 바뀔 때마다 백업 파일을 저절로 씁니다. 다른 컴퓨터에서 같은 폴더를 고르면
 * 그 파일을 불러와 이어서 쓸 수 있습니다. 크롬·엣지(컴퓨터용)에서만 됩니다.
 *
 * 폴더 안 파일
 *   우리센터회계_최신.json     전체 자료(영수증 사진 포함)
 *   우리센터회계_정보.json     언제, 어느 컴퓨터가 썼는지(작은 파일)
 *   지난백업/우리센터회계_YYYY-MM-DD.json   하루 한 개씩, 최근 60개
 *   지난백업/불러오기전_YYYY-MM-DD_HHMM.json  다른 자료를 불러오기 직전의 이 컴퓨터 자료
 */
(function () {
  'use strict';
  var S = window.Store, U = window.UI, esc = U.esc;
  var MAIN = '우리센터회계_최신.json', INFO = '우리센터회계_정보.json', OLD = '지난백업', KEEP = 60;
  var META_KEY = 'center-acnt-sync';
  var supported = typeof window.showDirectoryPicker === 'function';

  // ---------- 이 컴퓨터의 기록 ----------
  function readMeta() { try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch (e) { return {}; } }
  var meta = readMeta();
  if (!meta.device) meta.device = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { console.error(e); } }
  saveMeta();

  // ---------- 폴더 정보는 IndexedDB에 보관(다음에 열 때 다시 고르지 않게) ----------
  function kv(mode, fn) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('center-acnt-sync', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        var t = r.result.transaction('kv', mode), q = fn(t.objectStore('kv'));
        t.oncomplete = function () { res(q && q.result); r.result.close(); };
        t.onerror = function () { rej(t.error); };
      };
    });
  }
  function getDir() { return kv('readonly', function (o) { return o.get('dir'); }); }
  function setDir(h) { return kv('readwrite', function (o) { return h ? o.put(h, 'dir') : o.delete('dir'); }); }

  // ---------- 상태 ----------
  // off: 안 씀 / paused: 권한 다시 필요 / ok: 켜짐 / newer: 드라이브에 다른 컴퓨터의 새 자료 / conflict: 양쪽 다 바뀜 / error
  var dir = null, status = supported ? 'off' : 'unsupported', info = null, lastError = '';
  var timer = null, writing = false, again = false, quiet = false;

  function now() { return new Date().toISOString(); }
  function localTime(iso) {
    if (!iso) return '';
    var d = new Date(iso), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return U.today() + '_' + p(d.getHours()) + p(d.getMinutes()); }
  function dirty() { return !!meta.changedAt && (!meta.syncedAt || meta.changedAt > meta.syncedAt); }
  function localEmpty() { var s = S.get(); return !s.bookTx.length && !s.employees.length && !s.bankbooks.length; }

  // ---------- 파일 읽기·쓰기 ----------
  async function readJson(name) {
    try { var fh = await dir.getFileHandle(name); var f = await fh.getFile(); return JSON.parse(await f.text()); }
    catch (e) { if (e && e.name === 'NotFoundError') return null; throw e; }
  }
  async function writeFile(d, name, text) {
    var fh = await d.getFileHandle(name, { create: true });
    var w = await fh.createWritable(); await w.write(text); await w.close();
  }
  async function snapshot() {
    var data = JSON.parse(JSON.stringify(S.get()));
    data.__receipts = window.ReceiptDB ? await window.ReceiptDB.all() : {};
    return data;
  }
  async function pruneOld(od) {
    var names = [];
    for await (var e of od.values()) if (e.kind === 'file' && /^우리센터회계_\d{4}-\d{2}-\d{2}\.json$/.test(e.name)) names.push(e.name);
    names.sort();
    for (var i = 0; i < names.length - KEEP; i++) await od.removeEntry(names[i]);
  }

  async function writeNow() {
    if (!dir || status !== 'ok') return;
    if (writing) { again = true; return; }
    writing = true;
    try {
      // 그 사이 다른 컴퓨터가 썼는지 먼저 확인
      var cur = await readJson(INFO);
      if (cur && cur.savedAt !== meta.syncedAt && cur.device !== meta.device) { info = cur; setStatus(dirty() ? 'conflict' : 'newer'); return; }
      var at = now(), data = await snapshot();
      data.__meta = { savedAt: at, device: meta.device, deviceName: meta.deviceName || '' };
      var text = JSON.stringify(data);
      await writeFile(dir, MAIN, text);
      info = { savedAt: at, device: meta.device, deviceName: meta.deviceName || '', bookTx: S.get().bookTx.length };
      await writeFile(dir, INFO, JSON.stringify(info));
      meta.syncedAt = at;
      if (meta.dailyAt !== U.today()) {
        var od = await dir.getDirectoryHandle(OLD, { create: true });
        await writeFile(od, '우리센터회계_' + U.today() + '.json', text);
        await pruneOld(od);
        meta.dailyAt = U.today();
      }
      saveMeta(); lastError = ''; setStatus('ok');
    } catch (e) {
      console.error(e);
      if (e && e.name === 'NotAllowedError') setStatus('paused');
      else { lastError = (e && e.message) || String(e); setStatus('error'); }
    } finally {
      writing = false; paint();
      if (again) { again = false; schedule(1000); }
    }
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(function () { timer = null; writeNow(); }, ms == null ? 4000 : ms); paint(); }

  // 자료가 바뀔 때마다
  S.onSave(function () {
    if (quiet) return;
    meta.changedAt = now(); saveMeta();
    if (status === 'ok') schedule();
    else if (status === 'newer') setStatus('conflict');
  });

  // 폴더에 다시 연결된 뒤: 어느 쪽이 새것인지 판단
  async function check() {
    try {
      info = await readJson(INFO);
      if (!info) { setStatus('ok'); schedule(0); return; }
      if (info.savedAt === meta.syncedAt || info.device === meta.device) { setStatus('ok'); if (dirty() || info.savedAt !== meta.syncedAt) schedule(0); return; }
      setStatus(dirty() && !localEmpty() ? 'conflict' : 'newer');
    } catch (e) {
      console.error(e);
      if (e && e.name === 'NotAllowedError') setStatus('paused');
      else { lastError = (e && e.message) || String(e); setStatus('error'); }
    }
  }

  async function init() {
    if (!supported) return;
    try {
      dir = await getDir();
      if (!dir) { setStatus('off'); return; }
      var p = await dir.queryPermission({ mode: 'readwrite' });
      if (p === 'granted') await check(); else setStatus('paused');
    } catch (e) { console.error(e); setStatus('off'); }
  }

  // ---------- 화면 ----------
  function who(i) { return i && i.deviceName ? i.deviceName : '다른 컴퓨터'; }
  function badgeText() {
    switch (status) {
      case 'ok': return writing || (timer && dirty()) ? '자동 백업: 저장 중…' : '자동 백업: ' + (meta.syncedAt ? localTime(meta.syncedAt) + ' 저장됨' : '켜짐');
      case 'paused': return '자동 백업: 멈춤';
      case 'newer': return '자동 백업: 새 자료 있음';
      case 'conflict': return '자동 백업: 확인 필요';
      case 'error': return '자동 백업: 문제 생김';
      default: return '백업하기';
    }
  }
  function bar() {
    var b = '';
    if (status === 'paused') b = '구글 드라이브 자동 백업이 멈춰 있어요. 버튼을 한 번 눌러 다시 켜 주세요. <button class="btn btn-primary btn-sm" data-act="ab-resume">자동 백업 다시 켜기</button>';
    else if (status === 'newer') b = '구글 드라이브에 <b>' + esc(who(info)) + '</b>에서 ' + esc(localTime(info.savedAt)) + '에 저장한 더 새 자료가 있어요. <button class="btn btn-primary btn-sm" data-act="ab-load">불러오기</button>';
    else if (status === 'conflict') b = '이 컴퓨터와 <b>' + esc(who(info)) + '</b>(' + esc(localTime(info.savedAt)) + ' 저장) 양쪽에서 자료가 바뀌었어요. 어느 쪽을 쓸지 골라 주세요. <button class="btn btn-default btn-sm" data-act="ab-load">드라이브 자료 불러오기</button> <button class="btn btn-default btn-sm" data-act="ab-overwrite">이 컴퓨터 자료로 덮어쓰기</button>';
    else if (status === 'error') b = '자동 백업 중 문제가 생겼어요: ' + esc(lastError) + ' <button class="btn btn-default btn-sm" data-act="ab-retry">다시 시도</button>';
    return b;
  }
  function paint() {
    var a = document.querySelector('.tb-backup');
    if (a) { a.textContent = badgeText(); a.classList.toggle('tb-warn', ['paused', 'newer', 'conflict', 'error'].indexOf(status) >= 0); }
    var el = document.getElementById('syncBar');
    if (el) { var h = bar(); el.innerHTML = h ? '<div class="wrap">' + h + '</div>' : ''; el.hidden = !h; }
    var p = document.getElementById('abPanel');
    if (p) p.outerHTML = panel();
  }
  function setStatus(s) { status = s; paint(); }

  function panel() {
    var h = '<div class="panel" id="abPanel"><div class="panel-h">자동 백업 (구글 드라이브)</div>';
    if (!supported) return h + '<p>이 브라우저에서는 자동 백업을 쓸 수 없어요. 컴퓨터의 <b>크롬</b>이나 <b>엣지</b>로 열어 주세요.</p></div>';
    h += '<p>구글 드라이브 폴더를 한 번 골라 두면, 자료가 바뀔 때마다 그 폴더에 백업이 <b>저절로</b> 저장돼요. 집 노트북 등 다른 컴퓨터에서 같은 폴더를 고르면 이어서 쓸 수 있어요. 하루에 하나씩 지난 백업도 60일치 남겨요.</p>';
    if (status === 'off') {
      h += '<p><b>처음 한 번만:</b> 컴퓨터에 "Google Drive(PC용)"가 깔려 있어야 해요. 버튼을 누르고 <b>Google Drive → 내 드라이브 → 우리센터회계</b> 폴더를 고른 뒤 [이 폴더 선택]과 [파일 수정 허용]을 눌러 주세요. (폴더가 없으면 창에서 [새 폴더]로 만들면 돼요.)</p>' +
        '<button class="btn btn-primary" data-act="ab-pick">백업 폴더 고르기</button>';
    } else {
      h += '<table class="mini wide"><tr><th style="width:140px">폴더</th><td>' + esc(dir ? dir.name : '') + '</td></tr>' +
        '<tr><th>이 컴퓨터 이름</th><td>' + esc(meta.deviceName || '(없음)') + ' <button class="btn btn-default btn-sm" data-act="ab-name">바꾸기</button></td></tr>' +
        '<tr><th>상태</th><td>' + esc(badgeText().replace('자동 백업: ', '')) + '</td></tr>' +
        '<tr><th>드라이브 최신본</th><td>' + (info ? esc(localTime(info.savedAt) + ' · ' + who(info) + (info.device === meta.device ? ' (이 컴퓨터)' : '')) : '없음') + '</td></tr></table>' +
        '<p><button class="btn btn-primary" data-act="ab-now">지금 백업</button> <button class="btn btn-default" data-act="ab-load">드라이브에서 불러오기</button> <button class="btn btn-default" data-act="ab-pick">다른 폴더 고르기</button> <button class="btn btn-default" data-act="ab-off">자동 백업 끄기</button></p>';
    }
    return h + '</div>';
  }

  // ---------- 버튼 ----------
  function askName() {
    var n = prompt('이 컴퓨터 이름을 적어 주세요. (예: 센터 PC, 집 노트북)', meta.deviceName || '');
    if (n !== null && n.trim()) { meta.deviceName = n.trim().slice(0, 30); saveMeta(); }
  }
  U.act('ab-pick', async function () {
    var h;
    try { h = await window.showDirectoryPicker({ id: 'center-acnt-backup', mode: 'readwrite' }); }
    catch (e) { if (e && e.name === 'AbortError') return; throw e; }
    if (await h.requestPermission({ mode: 'readwrite' }) !== 'granted') { alert('폴더에 저장하려면 [파일 수정 허용]을 눌러 주세요.'); return; }
    dir = h; await setDir(h);
    if (!meta.deviceName) askName();
    meta.syncedAt = ''; saveMeta();
    await check();
    if (status === 'newer' && localEmpty() && confirm(who(info) + '에서 ' + localTime(info.savedAt) + '에 저장한 자료가 있어요. 지금 불러올까요?')) await loadFromDrive(true);
    else if (status === 'ok') U.toast('자동 백업을 켰어요.');
  });
  U.act('ab-resume', async function () {
    if (!dir) dir = await getDir();
    if (!dir) { setStatus('off'); return; }
    if (await dir.requestPermission({ mode: 'readwrite' }) === 'granted') { await check(); if (status === 'ok') U.toast('자동 백업을 다시 켰어요.'); }
  });
  U.act('ab-now', async function () { if (status !== 'ok') { await check(); } if (status === 'ok') { clearTimeout(timer); timer = null; await writeNow(); if (status === 'ok') U.toast('구글 드라이브 폴더에 저장했어요.'); } });
  U.act('ab-retry', function () { return check(); });
  U.act('ab-name', function () { askName(); paint(); if (status === 'ok') schedule(0); });
  U.act('ab-off', async function () {
    if (!confirm('자동 백업을 끌까요? 폴더에 있는 백업 파일은 그대로 남아요.')) return;
    clearTimeout(timer); timer = null; dir = null; info = null; await setDir(null); meta.syncedAt = ''; saveMeta(); setStatus('off');
  });
  U.act('ab-overwrite', async function () {
    if (!confirm('드라이브의 자료(' + who(info) + ', ' + localTime(info && info.savedAt) + ')를 이 컴퓨터 자료로 덮어쓸까요?\n드라이브 자료는 [지난백업] 폴더에 따로 남겨 둘게요.')) return;
    var od = await dir.getDirectoryHandle(OLD, { create: true });
    var fh = await dir.getFileHandle(MAIN); var f = await fh.getFile();
    await writeFile(od, '덮어쓰기전_' + stamp() + '.json', await f.text());
    meta.syncedAt = info.savedAt; saveMeta(); setStatus('ok'); clearTimeout(timer); timer = null; await writeNow();
    if (status === 'ok') U.toast('이 컴퓨터 자료로 저장했어요.');
  });
  U.act('ab-load', function () { return loadFromDrive(false); });

  async function loadFromDrive(skipAsk) {
    if (!dir) return;
    if (await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') return;
    var data = await readJson(MAIN);
    if (!data || data.version !== 2 || !Array.isArray(data.bookTx)) { alert('폴더에 불러올 백업 파일(' + MAIN + ')이 없어요.'); return; }
    var m = data.__meta || {};
    if (!skipAsk && !confirm('구글 드라이브 자료(' + (m.deviceName || '다른 컴퓨터') + ', ' + localTime(m.savedAt) + ' 저장, 장부 ' + data.bookTx.length.toLocaleString() + '건)로 이 컴퓨터 자료를 바꿀까요?\n지금 이 컴퓨터 자료는 [지난백업] 폴더에 따로 남겨 둘게요.')) return;
    if (!localEmpty()) {
      var od = await dir.getDirectoryHandle(OLD, { create: true });
      await writeFile(od, '불러오기전_' + stamp() + '.json', JSON.stringify(await snapshot()));
    }
    var rc = data.__receipts || {}; delete data.__receipts; delete data.__meta;
    quiet = true;
    try { S.replace(data); } finally { quiet = false; }
    if (window.ReceiptDB) for (var k in rc) await window.ReceiptDB.put(k, rc[k]);
    meta.syncedAt = m.savedAt || ''; meta.changedAt = meta.syncedAt; saveMeta();
    info = await readJson(INFO) || info;
    clearTimeout(timer); timer = null; status = 'ok';
    U.render(); U.toast('구글 드라이브 자료를 불러왔어요.');
  }

  // 다시 화면으로 돌아오면 다른 컴퓨터가 쓴 게 있는지 확인, 화면을 떠나면 바로 저장
  window.addEventListener('focus', function () { if (status === 'ok' && !writing && !dirty()) check(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && status === 'ok' && dirty()) { clearTimeout(timer); timer = null; writeNow(); } });

  var render = U.render;
  U.render = function () { render.apply(this, arguments); paint(); };

  window.AutoBackup = { panel: panel, init: init, status: function () { return status; } };
  init();
})();
