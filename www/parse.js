// 發票 QR code 與財政部 CSV 解析
(function (root) {
  function decodeBytes(bytes, enc) {
    try {
      if (enc === 'big5') return new TextDecoder('big5').decode(bytes);
      return new TextDecoder('utf-8').decode(bytes);
    } catch (e) {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }

  // 左側 QR：至少 77 字元的固定欄位
  function isLeftQR(text) {
    return /^[A-Z]{2}\d{8}\d{7}\d{4}[0-9A-Fa-f]{16}\d{16}/.test(text || '');
  }
  function isRightQR(text) {
    return (text || '').indexOf('**') === 0;
  }

  // bytes: Uint8Array（jsQR 的 binaryData）
  function bytesToQRText(bytes) {
    var ascii = decodeBytes(bytes, 'utf-8');
    if (isLeftQR(ascii)) {
      var parts = ascii.slice(77).split(':');
      var flag = parts[4];
      if (flag === '0') return decodeBytes(bytes, 'big5');
    }
    return ascii;
  }

  function parseItems(fields, encFlag) {
    var items = [];
    for (var i = 0; i + 2 < fields.length; i += 3) {
      var name = fields[i];
      if (!name) continue;
      if (encFlag === '2') {
        try { name = decodeBytes(Uint8Array.from(atob(name), function (c) { return c.charCodeAt(0); }), 'utf-8'); } catch (e) {}
      }
      var qty = parseFloat(fields[i + 1]);
      var price = parseFloat(fields[i + 2]);
      if (isNaN(qty) || isNaN(price)) continue;
      items.push({ name: name.trim(), qty: qty, price: price });
    }
    return items;
  }

  function parseLeftQR(text) {
    if (!isLeftQR(text)) return null;
    var y = parseInt(text.substr(10, 3), 10) + 1911;
    var date = y + '-' + text.substr(13, 2) + '-' + text.substr(15, 2);
    var rest = text.slice(77).split(':');
    // rest[0] 空字串, rest[1] 營業人自行使用區, rest[2] QR 內品項數, rest[3] 總品項數, rest[4] 編碼
    var encFlag = rest[4];
    return {
      invNo: text.substr(0, 10),
      date: date,
      random: text.substr(17, 4),
      sales: parseInt(text.substr(21, 8), 16),
      total: parseInt(text.substr(29, 8), 16),
      buyer: text.substr(37, 8),
      seller: text.substr(45, 8),
      itemCount: parseInt(rest[3], 10) || 0,
      encFlag: encFlag,
      items: parseItems(rest.slice(5), encFlag)
    };
  }

  function parseRightQR(text, encFlag) {
    if (!isRightQR(text)) return [];
    return parseItems(text.slice(2).split(':'), encFlag);
  }

  // 公司名稱縮短：好市多股份有限公司新莊分公司 → 好市多 新莊
  var FOREIGN = /^(新加坡商|香港商|英屬維京群島商|英屬開曼群島商|開曼群島商|薩摩亞商|塞席爾商|美商|日商|英商|德商|法商|荷蘭商|韓商|澳商|馬來西亞商|瑞士商|加拿大商)/;
  function shortStore(name) {
    var n = String(name || '').trim();
    if (!n) return n;
    n = n.replace(FOREIGN, '');
    var m = n.match(/^(.*?)(股份)?有限公司(.*)$/);
    if (!m || !m[1]) return n;
    var branch = m[3].replace(/分公司$/, '').replace(/^(台灣|臺灣)$/, '').trim();
    return branch ? m[1] + ' ' + branch : m[1];
  }

  // 一行 CSV（支援雙引號）
  function splitCSVLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  }

  function toDate(v) {
    v = String(v || '').trim();
    if (/^\d{8}$/.test(v)) return v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8);
    var p = v.split(/[\/-]/);
    if (p.length === 3 && /^\d{4}$/.test(p[0])) return p[0] + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2);
    if (p.length === 3 && /^\d{3}$/.test(p[0])) return (parseInt(p[0], 10) + 1911) + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2);
    return null;
  }

  // 財政部載具消費明細 CSV（有欄位名稱的新格式）：一行一個品項，依發票號碼合併
  function parseHeaderCSV(lines, h) {
    var col = function (name) { return h.indexOf(name); };
    var cInv = col('發票號碼'), cDate = col('發票日期'), cAmt = col('發票金額'), cStatus = col('發票狀態'),
      cStore = col('賣方名稱'), cName = col('消費明細_品名'), cQty = col('消費明細_數量'), cItemAmt = col('消費明細_金額');
    var map = {}, order = [];
    lines.forEach(function (line) {
      var f = splitCSVLine(line);
      var inv = (f[cInv] || '').replace('-', '');
      if (!/^[A-Z]{2}\d{8}$/.test(inv)) return;          // 說明文字、隱碼（作廢／捐贈）都略過
      if (cStatus >= 0 && /作廢/.test(f[cStatus] || '')) return;
      var date = toDate(f[cDate]);
      if (!date) return;
      var amt = parseFloat(f[cAmt]);
      if (isNaN(amt) && cItemAmt >= 0) amt = parseFloat(f[cItemAmt]);
      if (!map[inv]) {
        order.push(inv);
        var full = cStore >= 0 ? f[cStore] : '';
        map[inv] = { invNo: inv, date: date, store: shortStore(full), storeFull: full, total: 0, items: [] };
      }
      var r = map[inv];
      if (!isNaN(amt)) r.total += amt;
      var nm = cName >= 0 ? f[cName] : '';
      if (nm) r.items.push({ name: nm, qty: parseFloat(f[cQty]) || 1, price: isNaN(amt) ? 0 : amt });
    });
    return order.map(function (k) { var r = map[k]; r.total = Math.round(r.total * 100) / 100; return r; });
  }

  function parseCloudCSV(text) {
    var lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    for (var i = 0; i < Math.min(lines.length, 5); i++) {
      var h = splitCSVLine(lines[i]);
      if (h.indexOf('發票號碼') >= 0) return parseHeaderCSV(lines.slice(i + 1), h);
    }
    return parseLegacyCSV(lines);
  }

  // 舊格式：M|...（發票）與 D|...（品項）
  function parseLegacyCSV(lines) {
    var map = {};
    var order = [];
    lines.forEach(function (line) {
      var sep = line.indexOf('|') >= 0 ? '|' : ',';
      var f = line.split(sep).map(function (s) { return s.trim().replace(/^"|"$/g, ''); });
      var invIdx = -1;
      for (var i = 0; i < f.length; i++) if (/^[A-Z]{2}-?\d{8}$/.test(f[i])) { invIdx = i; break; }
      if (invIdx < 0) return;
      var invNo = f[invIdx].replace('-', '');
      if (f[0] === 'D') {
        if (!map[invNo]) return;
        var amt = parseFloat(f[invIdx + 1]);
        var nm = f[invIdx + 2] || '';
        if (nm) map[invNo].items.push({ name: nm, qty: 1, price: isNaN(amt) ? 0 : amt });
        return;
      }
      var date = null, total = null;
      f.forEach(function (v, k) {
        if (!date) date = toDate(v) && /^(19|20)\d{2}/.test(v) ? toDate(v) : null;
        if (k > invIdx && total === null && /^-?\d+(\.\d+)?$/.test(v)) total = parseFloat(v);
      });
      var store = '';
      for (var j = invIdx - 1; j >= 0; j--) {
        if (f[j] && !/^\d+$/.test(f[j]) && f[j] !== 'M' && !/^\d{4}[\/-]/.test(f[j])) { store = f[j]; break; }
      }
      if (!map[invNo]) order.push(invNo);
      map[invNo] = { invNo: invNo, date: date, store: shortStore(store), storeFull: store, total: total || 0, items: [] };
    });
    return order.map(function (k) { return map[k]; }).filter(function (r) { return r.date; });
  }

  var api = { bytesToQRText: bytesToQRText, isLeftQR: isLeftQR, isRightQR: isRightQR, parseLeftQR: parseLeftQR, parseRightQR: parseRightQR, parseCloudCSV: parseCloudCSV, shortStore: shortStore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InvoiceParse = api;
})(this);
