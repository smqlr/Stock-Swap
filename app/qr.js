/*!
 * StockSwap QR — компактный генератор QR-кодов (байтовый режим, уровни коррекции L/M/Q/H, версии 1–40).
 * Алгоритм повторяет эталонную реализацию Project Nayuki «QR Code generator library» (MIT).
 * API: QR.svg(text, { ecl: 'M', border: 4, label: 'QR-код' }) → строка <svg>.
 */
(function (global) {
  'use strict';

  var ECC_CODEWORDS = {
    L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  };
  var ECC_BLOCKS = {
    L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
  };
  var ECL_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  function utf8(text) {
    if (typeof TextEncoder !== 'undefined') return Array.prototype.slice.call(new TextEncoder().encode(text));
    var s = unescape(encodeURIComponent(text)), out = [];
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }

  function dataCodewords(ver, ecl) {
    return Math.floor(rawModules(ver) / 8) - ECC_CODEWORDS[ecl][ver] * ECC_BLOCKS[ecl][ver];
  }

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }

  function rsDivisor(degree) {
    var res = [];
    for (var i = 0; i < degree - 1; i++) res.push(0);
    res.push(1);
    var root = 1;
    for (var k = 0; k < degree; k++) {
      for (var j = 0; j < res.length; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return res;
  }

  function rsRemainder(data, divisor) {
    var res = divisor.map(function () { return 0; });
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res.shift();
      res.push(0);
      for (var j = 0; j < divisor.length; j++) res[j] ^= gfMul(divisor[j], factor);
    }
    return res;
  }

  function alignmentPositions(ver, size) {
    if (ver === 1) return [];
    var n = Math.floor(ver / 7) + 2;
    var step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    var res = [6];
    for (var pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }

  function maskBit(m, x, y) {
    switch (m) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return (x * y) % 2 + (x * y) % 3 === 0;
      case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
      default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
    }
  }

  function encode(text, ecl) {
    ecl = ECC_CODEWORDS[ecl] ? ecl : 'M';
    var bytes = utf8(String(text));
    var ver, capacity;
    for (ver = 1; ver <= 40; ver++) {
      capacity = dataCodewords(ver, ecl) * 8;
      if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= capacity) break;
    }
    if (ver > 40) throw new RangeError('QR: слишком длинные данные');

    // Битовый поток: режим «байты», длина, данные, терминатор, выравнивание, заполнители.
    var bits = [];
    var push = function (val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4);
    push(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(function (b) { push(b, 8); });
    push(0, Math.min(4, capacity - bits.length));
    push(0, (8 - (bits.length % 8)) % 8);
    for (var pad = 0xEC; bits.length < capacity; pad ^= 0xEC ^ 0x11) push(pad, 8);
    var data = [];
    for (var b = 0; b < bits.length; b += 8) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | bits[b + j];
      data.push(v);
    }

    // Коррекция ошибок Рида — Соломона и перемежение блоков.
    var numBlocks = ECC_BLOCKS[ecl][ver], eccLen = ECC_CODEWORDS[ecl][ver];
    var raw = Math.floor(rawModules(ver) / 8);
    var numShort = numBlocks - (raw % numBlocks), shortLen = Math.floor(raw / numBlocks);
    var divisor = rsDivisor(eccLen), blocks = [];
    for (var i = 0, k = 0; i < numBlocks; i++) {
      var dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      var ecc = rsRemainder(dat, divisor);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var codewords = [];
    for (var c = 0; c < blocks[0].length; c++) {
      for (var bl = 0; bl < blocks.length; bl++) {
        if (c !== shortLen - eccLen || bl >= numShort) codewords.push(blocks[bl][c]);
      }
    }

    var size = ver * 4 + 17, mod = [], fn = [];
    for (var y = 0; y < size; y++) {
      mod.push(new Array(size).fill(false));
      fn.push(new Array(size).fill(false));
    }
    var setF = function (x, yy, dark) { mod[yy][x] = dark; fn[yy][x] = true; };

    // Служебные узоры: синхронизация, поисковые и выравнивающие узоры.
    for (var t = 0; t < size; t++) { setF(6, t, t % 2 === 0); setF(t, 6, t % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (p) {
      for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = p[0] + dx, yy = p[1] + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
        }
      }
    });
    var al = alignmentPositions(ver, size), na = al.length;
    for (var ai = 0; ai < na; ai++) {
      for (var aj = 0; aj < na; aj++) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === na - 1) || (ai === na - 1 && aj === 0)) continue;
        for (var ady = -2; ady <= 2; ady++) {
          for (var adx = -2; adx <= 2; adx++) {
            setF(al[ai] + adx, al[aj] + ady, Math.max(Math.abs(adx), Math.abs(ady)) !== 1);
          }
        }
      }
    }

    var drawFormat = function (mask) {
      var d = (ECL_FORMAT_BITS[ecl] << 3) | mask, rem = d;
      for (var r = 0; r < 10; r++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var fb = ((d << 10) | rem) ^ 0x5412;
      var g = function (n) { return ((fb >>> n) & 1) === 1; };
      for (var a = 0; a <= 5; a++) setF(8, a, g(a));
      setF(8, 7, g(6)); setF(8, 8, g(7)); setF(7, 8, g(8));
      for (var e = 9; e < 15; e++) setF(14 - e, 8, g(e));
      for (var f = 0; f < 8; f++) setF(size - 1 - f, 8, g(f));
      for (var h = 8; h < 15; h++) setF(8, size - 15 + h, g(h));
      setF(8, size - 8, true);
    };
    drawFormat(0);

    if (ver >= 7) {
      var vrem = ver;
      for (var vr = 0; vr < 12; vr++) vrem = (vrem << 1) ^ ((vrem >>> 11) * 0x1F25);
      var vbits = (ver << 12) | vrem;
      for (var vi = 0; vi < 18; vi++) {
        var bit = ((vbits >>> vi) & 1) === 1, va = size - 11 + (vi % 3), vb = Math.floor(vi / 3);
        setF(va, vb, bit);
        setF(vb, va, bit);
      }
    }

    // Размещение кодовых слов зигзагом.
    var bi = 0, total = codewords.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var jj = 0; jj < 2; jj++) {
          var x = right - jj, upward = ((right + 1) & 2) === 0, yy2 = upward ? size - 1 - vert : vert;
          if (!fn[yy2][x] && bi < total) {
            mod[yy2][x] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1;
            bi++;
          }
        }
      }
    }

    var applyMask = function (m) {
      for (var my = 0; my < size; my++) {
        for (var mx = 0; mx < size; mx++) {
          if (!fn[my][mx] && maskBit(m, mx, my)) mod[my][mx] = !mod[my][mx];
        }
      }
    };

    var penalty = function () {
      var p = 0, dark = 0, a, q, run1, run2;
      for (a = 0; a < size; a++) {
        run1 = 1; run2 = 1;
        for (q = 0; q < size; q++) {
          if (mod[a][q]) dark++;
          if (q === 0) continue;
          if (mod[a][q] === mod[a][q - 1]) run1++; else { if (run1 >= 5) p += run1 - 2; run1 = 1; }
          if (mod[q][a] === mod[q - 1][a]) run2++; else { if (run2 >= 5) p += run2 - 2; run2 = 1; }
        }
        if (run1 >= 5) p += run1 - 2;
        if (run2 >= 5) p += run2 - 2;
      }
      for (a = 0; a < size - 1; a++) {
        for (q = 0; q < size - 1; q++) {
          var cc = mod[a][q];
          if (cc === mod[a][q + 1] && cc === mod[a + 1][q] && cc === mod[a + 1][q + 1]) p += 3;
        }
      }
      var p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      for (a = 0; a < size; a++) {
        for (q = 0; q + 11 <= size; q++) {
          var r1 = true, r2 = true, c1 = true, c2 = true;
          for (var z = 0; z < 11; z++) {
            var rv = mod[a][q + z] ? 1 : 0, cv = mod[q + z][a] ? 1 : 0;
            if (rv !== p1[z]) r1 = false;
            if (rv !== p2[z]) r2 = false;
            if (cv !== p1[z]) c1 = false;
            if (cv !== p2[z]) c2 = false;
          }
          p += (r1 ? 40 : 0) + (r2 ? 40 : 0) + (c1 ? 40 : 0) + (c2 ? 40 : 0);
        }
      }
      var all = size * size;
      p += Math.max(0, Math.ceil(Math.abs(dark * 20 - all * 10) / all) - 1) * 10;
      return p;
    };

    var best = 0, bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      var score = penalty();
      if (score < bestScore) { bestScore = score; best = m; }
      applyMask(m);
    }
    applyMask(best);
    drawFormat(best);
    return { size: size, version: ver, modules: mod };
  }

  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function svg(text, opts) {
    opts = opts || {};
    var q = encode(text, opts.ecl || 'M');
    var border = opts.border == null ? 4 : opts.border;
    var n = q.size + border * 2, d = '';
    for (var y = 0; y < q.size; y++) {
      var x = 0;
      while (x < q.size) {
        if (!q.modules[y][x]) { x++; continue; }
        var start = x;
        while (x < q.size && q.modules[y][x]) x++;
        d += 'M' + (start + border) + ' ' + (y + border) + 'h' + (x - start) + 'v1h-' + (x - start) + 'z';
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges" role="img" aria-label="' +
      escAttr(opts.label || 'QR-код') + '"><rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  global.QR = { encode: encode, svg: svg };
})(typeof window !== 'undefined' ? window : globalThis);
