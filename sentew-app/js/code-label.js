/* SEN TEW - generation locale du code-barres Code 128 et du QR code.
   Aucun appel reseau : tout est dessine dans la page. */
(function () {
  'use strict';

  var BARS = [
    '11011001100','11001101100','11001100110','10010011000','10010001100',
    '10001001100','10011001000','10011000100','10001100100','11001001000',
    '11001000100','11000100100','10110011100','10011011100','10011001110',
    '10111001100','10011101100','10011100110','11001110010','11001011100',
    '11001001110','11011100100','11001110100','11101101110','11101001100',
    '11100101100','11100100110','11101100100','11100110100','11100110010',
    '11011011000','11011000110','11000110110','10100011000','10001011000',
    '10001000110','10110001000','10001101000','10001100010','11010001000',
    '11000101000','11000100010','10110111000','10110001110','10001101110',
    '10111011000','10111000110','10001110110','11101110110','11010001110',
    '11000101110','11011101000','11011100010','11011101110','11101011000',
    '11101000110','11100010110','11101101000','11101100010','11100011010',
    '11101111010','11001000010','11110001010','10100110000','10100001100',
    '10010110000','10010000110','10000101100','10000100110','10110010000',
    '10110000100','10011010000','10011000010','10000110100','10000110010',
    '11000010010','11001010000','11110111010','11000010100','10001111010',
    '10100111100','10010111100','10010011110','10111100100','10011110100',
    '10011110010','11110100100','11110010100','11110010010','11011011110',
    '11011110110','11110110110','10101111000','10100011110','10001011110',
    '10111101000','10111100010','11110101000','11110100010','10111011110',
    '10111101110','11101011110','11110101110','11010000100','11010010000',
    '11010011100','1100011101011'
  ];

  function code128Bits(text) {
    var s = String(text || '').replace(/[^\x20-\x7E]/g, '');
    if (!s) s = 'SENTEW';
    var codes = [104];
    var sum = 104;
    for (var i = 0; i < s.length; i++) {
      var v = s.charCodeAt(i) - 32;
      codes.push(v);
      sum += v * (i + 1);
    }
    codes.push(sum % 103);
    codes.push(106);
    return codes.map(function (c) { return BARS[c] || ''; }).join('');
  }

  function escapeAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }

  /* Code-barres Code 128 (jeu B) en SVG, largeur 100%, hauteur opt. */
  function barcodeSvg(text, opts) {
    opts = opts || {};
    var bits = code128Bits(text);
    var quiet = 10;
    var moduleW = 2;
    var height = opts.height || 58;
    var total = (bits.length + quiet * 2);
    var rects = [];
    rects = [];
    var pos = quiet;
    var i = 0;
    while (i < bits.length) {
      var bit = bits.charAt(i);
      var runLen = 1;
      while (i + runLen < bits.length && bits.charAt(i + runLen) === bit) runLen++;
      if (bit === '1') {
        rects.push('<rect x="' + (pos * moduleW) + '" y="0" width="' + (runLen * moduleW) + '" height="' + height + '"/>');
      }
      pos += runLen;
      i += runLen;
    }
    var w = total * moduleW;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + height + '" width="100%" height="' + height + '" preserveAspectRatio="none" role="img" aria-label="Code-barres ' + escapeAttr(text) + '">' +
      '<rect width="' + w + '" height="' + height + '" fill="#fff"/>' +
      '<g fill="#000">' + rects.join('') + '</g></svg>';
  }

  /* QR code en SVG via le generateur local (qrcode.min.js). */
  function qrSvg(text, opts) {
    opts = opts || {};
    try {
      if (typeof window.qrcode !== 'function') return '';
      var qr = window.qrcode(0, 'M');
      qr.addData(String(text || ''));
      qr.make();
      var n = qr.getModuleCount();
      var cell = opts.cell || 4;
      var margin = opts.margin == null ? 2 : opts.margin;
      var size = (n + margin * 2) * cell;
      var rects = [];
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) {
            rects.push('<rect x="' + ((c + margin) * cell) + '" y="' + ((r + margin) * cell) + '" width="' + cell + '" height="' + cell + '"/>');
          }
        }
      }
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="100%" height="100%" role="img" aria-label="QR code ' + escapeAttr(text) + '">' +
        '<rect width="' + size + '" height="' + size + '" fill="#fff"/>' +
        '<g fill="#000">' + rects.join('') + '</g></svg>';
    } catch (e) {
      return '';
    }
  }

  function normalizeScanCode(raw) {
    var v = String(raw == null ? '' : raw).trim();
    if (!v) return '';
    if (/^SENTEW\|/i.test(v)) v = v.split('|')[1] || '';
    else if (/^SENTEW:/i.test(v)) v = v.slice(7);
    return v.trim().toUpperCase();
  }

  window.SENTEW_LABEL = {
    barcodeSvg: barcodeSvg,
    qrSvg: qrSvg,
    normalizeScanCode: normalizeScanCode
  };
})();
