/*
 * StockSwap — нейросеть для распознавания вещей, без зависимостей.
 *
 * MobileNetV3-Large, дообученная на одежде (см. ml/README.md). Веса — model/model.json + model/model.bin:
 * BatchNorm вшит в свёртки; крупные свёртки 1×1 хранятся в int8, остальное — в float16. Тензоры — Float32Array в порядке HWC.
 *
 *   var net = SSNet.load(spec, arrayBuffer);   // spec — model.json, arrayBuffer — model.bin
 *   var logits = net.run(rgb);                  // rgb — Float32Array 224*224*3, значения 0..255
 *
 * Работает в браузере (в Web Worker) и в Node (для сверки с TensorFlow).
 */
(function (root) {
  'use strict';

  /* float16 → float32 (Float16Array есть не во всех браузерах). */
  function half(h) {
    var s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, m = h & 0x3ff;
    if (e === 0) return s * m * 5.960464477539063e-8;
    if (e === 31) return m ? NaN : s * Infinity;
    return s * (1 + m / 1024) * Math.pow(2, e - 15);
  }

  /* model.bin: float32 (смещения, масштабы) | float16 (мелкие слои) | int8 (крупные свёртки 1×1, масштаб на выходной канал). */
  function view(spec, buf) {
    var nh = spec.halfCount || 0, ni = spec.intCount || 0;
    var floats = new Float32Array(buf, 0, spec.floatCount);
    var halfs = nh ? new Uint16Array(buf, spec.floatCount * 4, nh) : null;
    var ints = ni ? new Int8Array(buf, spec.floatCount * 4 + nh * 2, ni) : null;
    function f(ref) { return floats.subarray(ref[0], ref[0] + ref[1]); }
    function w(ref) {
      var out, i;
      if (ref.f) return f(ref.f);
      if (ref.h) {
        var hs = halfs.subarray(ref.h[0], ref.h[0] + ref.h[1]);
        out = new Float32Array(hs.length);
        for (i = 0; i < hs.length; i++) out[i] = half(hs[i]);
        return out;
      }
      var q = ints.subarray(ref.q[0], ref.q[0] + ref.q[1]), s = f(ref.s), co = s.length;
      out = new Float32Array(q.length);
      for (i = 0; i < q.length; i++) out[i] = q[i] * s[i % co];
      return out;
    }
    return { f: f, w: w };
  }

  function prep(L, v) {
    return { k: L.k, s: L.s, act: L.act, dw: L.dw, cout: L.cout, pad: L.pad || null, same: !!L.same, w: v.w(L.w), b: v.f(L.b) };
  }

  function act(x, kind) {
    var i, n = x.length, t;
    if (kind === 'relu') { for (i = 0; i < n; i++) if (x[i] < 0) x[i] = 0; }
    else if (kind === 'hswish') {
      for (i = 0; i < n; i++) { t = x[i] + 3; t = t < 0 ? 0 : t > 6 ? 6 : t; x[i] = x[i] * t / 6; }
    }
    return x;
  }

  function pads(L, H, W) {
    if (L.pad) return L.pad;
    if (L.same) {
      var oh = Math.ceil(H / L.s), ow = Math.ceil(W / L.s);
      var ph = Math.max((oh - 1) * L.s + L.k - H, 0), pw = Math.max((ow - 1) * L.s + L.k - W, 0);
      return [ph >> 1, ph - (ph >> 1), pw >> 1, pw - (pw >> 1)];
    }
    return [0, 0, 0, 0];
  }

  /* Обычная свёртка kxk (первый слой) и 1x1 (основная часть вычислений). */
  function conv(x, H, W, C, L) {
    var Co = L.cout, w = L.w, b = L.b, k = L.k, s = L.s, o, p, ci, co, a, wr, i;
    if (k === 1 && s === 1) {
      var n = H * W, out = new Float32Array(n * Co);
      for (p = 0; p < n; p++) {
        o = p * Co; i = p * C;
        for (co = 0; co < Co; co++) out[o + co] = b[co];
        for (ci = 0; ci < C; ci++) {
          a = x[i + ci];
          if (a === 0) continue;
          wr = ci * Co;
          for (co = 0; co < Co; co++) out[o + co] += a * w[wr + co];
        }
      }
      return { x: act(out, L.act), H: H, W: W, C: Co };
    }
    var pd = pads(L, H, W), Ho = Math.floor((H + pd[0] + pd[1] - k) / s) + 1, Wo = Math.floor((W + pd[2] + pd[3] - k) / s) + 1;
    var y = new Float32Array(Ho * Wo * Co), oy, ox, ky, kx, iy, ix;
    for (oy = 0; oy < Ho; oy++) for (ox = 0; ox < Wo; ox++) {
      o = (oy * Wo + ox) * Co;
      for (co = 0; co < Co; co++) y[o + co] = b[co];
      for (ky = 0; ky < k; ky++) {
        iy = oy * s - pd[0] + ky;
        if (iy < 0 || iy >= H) continue;
        for (kx = 0; kx < k; kx++) {
          ix = ox * s - pd[2] + kx;
          if (ix < 0 || ix >= W) continue;
          i = (iy * W + ix) * C;
          for (ci = 0; ci < C; ci++) {
            a = x[i + ci]; wr = ((ky * k + kx) * C + ci) * Co;
            for (co = 0; co < Co; co++) y[o + co] += a * w[wr + co];
          }
        }
      }
    }
    return { x: act(y, L.act), H: Ho, W: Wo, C: Co };
  }

  function depthwise(x, H, W, C, L) {
    var k = L.k, s = L.s, w = L.w, b = L.b, pd = pads(L, H, W);
    var Ho = Math.floor((H + pd[0] + pd[1] - k) / s) + 1, Wo = Math.floor((W + pd[2] + pd[3] - k) / s) + 1;
    var y = new Float32Array(Ho * Wo * C), oy, ox, ky, kx, iy, ix, o, i, wo, c;
    for (oy = 0; oy < Ho; oy++) for (ox = 0; ox < Wo; ox++) {
      o = (oy * Wo + ox) * C;
      for (c = 0; c < C; c++) y[o + c] = b[c];
      for (ky = 0; ky < k; ky++) {
        iy = oy * s - pd[0] + ky;
        if (iy < 0 || iy >= H) continue;
        for (kx = 0; kx < k; kx++) {
          ix = ox * s - pd[2] + kx;
          if (ix < 0 || ix >= W) continue;
          i = (iy * W + ix) * C; wo = (ky * k + kx) * C;
          for (c = 0; c < C; c++) y[o + c] += x[i + c] * w[wo + c];
        }
      }
    }
    return { x: act(y, L.act), H: Ho, W: Wo, C: C };
  }

  function dense(v, D) {
    var Ci = v.length, Co = D.cout, out = new Float32Array(Co), ci, co, a, wr;
    for (co = 0; co < Co; co++) out[co] = D.b[co];
    for (ci = 0; ci < Ci; ci++) { a = v[ci]; wr = ci * Co; for (co = 0; co < Co; co++) out[co] += a * D.w[wr + co]; }
    return out;
  }

  function gap(t) {
    var n = t.H * t.W, C = t.C, g = new Float32Array(C), p, c;
    for (p = 0; p < n; p++) for (c = 0; c < C; c++) g[c] += t.x[p * C + c];
    for (c = 0; c < C; c++) g[c] /= n;
    return g;
  }

  /* Squeeze-and-excite: GAP → 1x1 + ReLU → 1x1 + hard-sigmoid → умножение по каналам. */
  function se(t, S) {
    var r = act(dense(gap(t), S[0]), 'relu'), e = dense(r, S[1]), C = t.C, n = t.H * t.W, p, c, v;
    for (c = 0; c < C; c++) { v = (e[c] + 3) / 6; e[c] = v < 0 ? 0 : v > 1 ? 1 : v; }
    for (p = 0; p < n; p++) for (c = 0; c < C; c++) t.x[p * C + c] *= e[c];
    return t;
  }

  function load(spec, buf) {
    var v = view(spec, buf);
    function d(D) { return { w: v.w(D.w), b: v.f(D.b), cout: D.cout }; }
    var net = {
      classes: spec.classes,
      size: spec.input[0],
      stem: prep(spec.stem, v),
      blocks: spec.blocks.map(function (B) {
        return {
          expand: B.expand ? prep(B.expand, v) : null,
          dw: prep(B.dw, v),
          se: B.se ? [d(B.se[0]), d(B.se[1])] : null,
          project: prep(B.project, v),
          residual: B.residual
        };
      }),
      last: prep(spec.last, v),
      head: d(spec.head)
    };
    net.features = function (rgb) {
      var S = net.size, x = new Float32Array(rgb.length), i;
      for (i = 0; i < rgb.length; i++) x[i] = rgb[i] / 127.5 - 1;
      var t = conv(x, S, S, 3, net.stem);
      net.blocks.forEach(function (B) {
        var inp = t;
        if (B.expand) t = conv(t.x, t.H, t.W, t.C, B.expand);
        t = depthwise(t.x, t.H, t.W, t.C, B.dw);
        if (B.se) t = se(t, B.se);
        t = conv(t.x, t.H, t.W, t.C, B.project);
        if (B.residual) for (var j = 0; j < t.x.length; j++) t.x[j] += inp.x[j];
      });
      t = conv(t.x, t.H, t.W, t.C, net.last);
      return gap(t);
    };
    net.run = function (rgb) { return dense(net.features(rgb), net.head); };
    return net;
  }

  function softmax(z) {
    var m = -Infinity, s = 0, out = new Float32Array(z.length), i;
    for (i = 0; i < z.length; i++) if (z[i] > m) m = z[i];
    for (i = 0; i < z.length; i++) { out[i] = Math.exp(z[i] - m); s += out[i]; }
    for (i = 0; i < z.length; i++) out[i] /= s;
    return out;
  }

  var api = { load: load, softmax: softmax };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SSNet = api;
})(typeof self !== 'undefined' ? self : this);
