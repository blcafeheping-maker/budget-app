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

  // 財政部載具消費明細 CSV：M|...（發票）與 D|...（品項）
  function parseCloudCSV(text) {
    var lines = text.replace(/^﻿/, '').split(/\r?\n/);
    var map = {};
    var order = [];
    lines.forEach(function (line) {
      if (!line.trim()) return;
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
        if (!date && /^\d{8}$/.test(v) && /^(19|20)/.test(v)) date = v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8);
        else if (!date && /^\d{4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(v)) {
          var p = v.split(/[\/-]/); date = p[0] + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2);
        }
        if (k > invIdx && total === null && /^\d+(\.\d+)?$/.test(v)) total = parseFloat(v);
      });
      // 店名：發票號碼前一欄；若是統編（8 碼數字）就再往前
      var store = '';
      for (var j = invIdx - 1; j >= 0; j--) {
        if (f[j] && !/^\d+$/.test(f[j]) && f[j] !== 'M' && !/^\d{4}[\/-]/.test(f[j])) { store = f[j]; break; }
      }
      if (!map[invNo]) order.push(invNo);
      map[invNo] = { invNo: invNo, date: date, store: store, total: total || 0, items: [] };
    });
    return order.map(function (k) { return map[k]; }).filter(function (r) { return r.date; });
  }

  var api = { bytesToQRText: bytesToQRText, isLeftQR: isLeftQR, isRightQR: isRightQR, parseLeftQR: parseLeftQR, parseRightQR: parseRightQR, parseCloudCSV: parseCloudCSV };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InvoiceParse = api;
})(this);
