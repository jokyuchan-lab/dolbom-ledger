/*
 * 엑셀 파일 읽기 (외부 라이브러리 없이)
 * 지원: .xlsx, .csv, HTML 표로 된 .xls(은행·공단에서 많이 쓰는 형식)
 * 옛날 형식(.xls BIFF)은 엑셀에서 "다른 이름으로 저장 → .xlsx"로 바꿔서 올려 주세요.
 * 결과: Promise<string[][]> (첫 번째 시트)
 */
(function (root) {
  'use strict';

  function readFile(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsArrayBuffer(file);
    });
  }

  function decodeText(buf) {
    var u8 = new Uint8Array(buf);
    var utf = new TextDecoder('utf-8', { fatal: false }).decode(u8);
    if (utf.indexOf('�') >= 0) {
      try { return new TextDecoder('euc-kr').decode(u8); } catch (e) { /* 무시 */ }
    }
    return utf.replace(/^﻿/, '');
  }

  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false;
    var delim = (text.split('\n')[0].match(/\t/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? '\t' : ',';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function parseHTML(text) {
    var doc = new DOMParser().parseFromString(text, 'text/html');
    var tables = Array.prototype.slice.call(doc.querySelectorAll('table'));
    if (!tables.length) return [];
    tables.sort(function (a, b) { return b.rows.length - a.rows.length; });
    return Array.prototype.map.call(tables[0].rows, function (r) {
      return Array.prototype.map.call(r.cells, function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); });
    });
  }

  async function inflate(data) {
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([data]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function unzip(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), files = {};
    var eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip');
    var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
    for (var n = 0; n < count; n++) {
      var method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      var nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
      var local = dv.getUint32(off + 42, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nlen));
      var lnlen = dv.getUint16(local + 26, true), lxlen = dv.getUint16(local + 28, true);
      var start = local + 30 + lnlen + lxlen;
      files[name] = { method: method, data: u8.subarray(start, start + csize) };
      off += 46 + nlen + xlen + clen;
    }
    return {
      text: async function (name) {
        var f = files[name]; if (!f) return null;
        var d = f.method === 8 ? await inflate(f.data) : f.data;
        return new TextDecoder().decode(d);
      },
      names: Object.keys(files)
    };
  }

  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(ref), n = 0;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }

  async function parseXLSX(buf) {
    var z = await unzip(buf);
    var p = new DOMParser();
    var shared = [];
    var ss = await z.text('xl/sharedStrings.xml');
    if (ss) {
      var sd = p.parseFromString(ss, 'application/xml');
      Array.prototype.forEach.call(sd.getElementsByTagName('si'), function (si) {
        shared.push(Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent; }).join(''));
      });
    }
    var sheetName = z.names.filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort()[0];
    var sx = p.parseFromString(await z.text(sheetName), 'application/xml');
    var rows = [];
    Array.prototype.forEach.call(sx.getElementsByTagName('row'), function (r) {
      var ri = Number(r.getAttribute('r')) - 1, arr = [];
      Array.prototype.forEach.call(r.getElementsByTagName('c'), function (c) {
        var t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], val = '';
        if (t === 's') val = shared[Number(v ? v.textContent : 0)] || '';
        else if (t === 'inlineStr') val = Array.prototype.map.call(c.getElementsByTagName('t'), function (x) { return x.textContent; }).join('');
        else if (v) { val = v.textContent; if (t !== 'str' && t !== 'b' && val !== '' && !isNaN(val)) val = Number(val); }
        arr[colIndex(c.getAttribute('r'))] = val;
      });
      for (var k = 0; k < arr.length; k++) if (arr[k] === undefined) arr[k] = '';
      rows[ri] = arr;
    });
    for (var j = 0; j < rows.length; j++) if (!rows[j]) rows[j] = [];
    return rows;
  }

  async function read(file) {
    var buf = await readFile(file);
    var head = new Uint8Array(buf.slice(0, 8));
    if (head[0] === 0x50 && head[1] === 0x4b) return parseXLSX(buf);              // zip → xlsx
    if (head[0] === 0xD0 && head[1] === 0xCF) throw new Error('OLD_XLS');           // 옛날 xls
    var text = decodeText(buf);
    if (/<table/i.test(text)) return parseHTML(text);
    return parseCSV(text);
  }

  root.XlsxLite = { read: read, parseCSV: parseCSV };
})(this);
