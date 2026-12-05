/*
 * StockSwap — фоновый поток распознавания вещи.
 * Загружает модель (model/model.json + model/model.bin) один раз и считает вероятности классов,
 * чтобы анимация сканера не подвисала. Сообщения:
 *   → { type: 'warmup' }                                  — загрузить модель заранее
 *   → { type: 'run', id, rgb: Float32Array(224*224*3), tta } — распознать кадр (0..255, HWC)
 *   ← { type: 'ready', classes }  /  { type: 'result', id, probs, ms }  /  { type: 'error', id, message }
 */
/* global SSNet */
importScripts('ai-net.js');

var MODEL = 'model/';
var netPromise = null;

function loadNet() {
  if (!netPromise) {
    netPromise = Promise.all([
      fetch(MODEL + 'model.json').then(function (r) { if (!r.ok) throw new Error('model.json ' + r.status); return r.json(); }),
      fetch(MODEL + 'model.bin').then(function (r) { if (!r.ok) throw new Error('model.bin ' + r.status); return r.arrayBuffer(); })
    ]).then(function (res) {
      var net = SSNet.load(res[0], res[1]);
      net.meta = res[0];
      return net;
    });
    netPromise.catch(function () { netPromise = null; });
  }
  return netPromise;
}

/* Отражённая копия кадра — второй проход для устойчивости (test-time augmentation). */
function mirror(rgb, S) {
  var out = new Float32Array(rgb.length), y, x, i, j;
  for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
    i = (y * S + x) * 3; j = (y * S + (S - 1 - x)) * 3;
    out[j] = rgb[i]; out[j + 1] = rgb[i + 1]; out[j + 2] = rgb[i + 2];
  }
  return out;
}

self.onmessage = function (e) {
  var m = e.data || {};
  if (m.type === 'warmup') {
    loadNet().then(function (net) { self.postMessage({ type: 'ready', classes: net.classes }); },
      function (err) { self.postMessage({ type: 'error', id: null, message: String(err && err.message || err) }); });
    return;
  }
  if (m.type !== 'run') return;
  loadNet().then(function (net) {
    var t = Date.now(), S = net.size;
    var a = SSNet.softmax(net.run(m.rgb)), top = Math.max.apply(null, Array.prototype.slice.call(a));
    // Второй проход по отражённому кадру — только если первый не уверен: на телефоне это экономит ~0,5 с.
    if (m.tta && top < 0.85) {
      var b = SSNet.softmax(net.run(mirror(m.rgb, S)));
      for (var i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) / 2;
    }
    self.postMessage({ type: 'result', id: m.id, probs: Array.prototype.slice.call(a), classes: net.classes, ms: Date.now() - t });
  }).catch(function (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  });
};
