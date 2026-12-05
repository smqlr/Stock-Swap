/*
 * StockSwap — распознавание вещи по фото.
 *
 * analyzeItem(photo, options) → Promise<Result>
 *   photo    — dataURL (image/jpeg) кадра 3:4 с камеры или из галереи;
 *   options  — { hint: 'jeans' | 'outer' | … } — категория, из которой открыли сканер. Это только подсказка:
 *              она решает спор, когда модель сомневается между категориями, но не перебивает уверенный ответ.
 *              { forceReject: true } — демо-сценарий «вещь с дефектом» (дефекты модель не видит, см. ниже).
 *
 * Как работает. Нейросеть MobileNetV3-Large, дообученная на ~75 тыс. фото одежды (ml/README.md), запускается
 * прямо на телефоне — в Web Worker (ai-worker.js, движок ai-net.js, веса model/). Фото никуда не отправляется.
 * Модель отличает 20 типов вещей, бельё и купальники, головные уборы и «не одежду». Перед этим проверяется,
 * не слишком ли фото тёмное, пересвеченное или смазанное.
 *
 * Чего модель НЕ умеет: бренд и состояние (пятна, дыры, износ) по фото не определяются. Состояние покупатель
 * отмечает сам на экране оценки, итог подтверждает кассир при приёме.
 *
 *   Result (принято):    { accepted: true, typeId, type, categoryId, category, group, conditionId, condition, points,
 *                          brand: '', confidence, unsure, alternatives: [{ typeId, type, categoryId, p }] }
 *   Result (не принято): { accepted: false, kind, typeId, type, categoryId, category, reason, advice, confidence }
 *     kind: 'photo' (тёмное/смазанное фото), 'notclothing', 'underwear', 'hat', 'defect' (демо)
 */
(function (global) {
  'use strict';

  var SIZE = 224;

  /* Типы вещей, которые различает модель → категория приложения (null — не принимаем). */
  var TYPES = {
    tshirt: { name: 'Футболка', cat: 'tees' },
    polo: { name: 'Поло', cat: 'tees' },
    longsleeve: { name: 'Лонгслив', cat: 'tees' },
    top: { name: 'Топ, майка', cat: 'tees' },
    hoodie: { name: 'Худи, свитшот', cat: 'knit' },
    shirt: { name: 'Рубашка, блузка', cat: 'shirts' },
    sweater: { name: 'Свитер', cat: 'knit' },
    cardigan: { name: 'Кардиган', cat: 'knit' },
    jacket: { name: 'Куртка', cat: 'outer' },
    blazer: { name: 'Пиджак', cat: 'outer' },
    coat: { name: 'Пальто', cat: 'outer' },
    jeans: { name: 'Джинсы', cat: 'jeans' },
    trousers: { name: 'Брюки', cat: 'jeans' },
    shorts: { name: 'Шорты', cat: 'jeans' },
    skirt: { name: 'Юбка', cat: 'dresses' },
    dress: { name: 'Платье', cat: 'dresses' },
    jumpsuit: { name: 'Комбинезон', cat: 'dresses' },
    shoes: { name: 'Обувь', cat: 'shoes' },
    bag: { name: 'Сумка', cat: 'bags' },
    backpack: { name: 'Рюкзак', cat: 'bags' },
    hat: { name: 'Головной убор', cat: null },
    underwear: { name: 'Бельё, купальник', cat: null },
    other: { name: 'Не одежда', cat: null }
  };

  var CONDITIONS = [
    { id: 'excellent', name: 'Отличное' },
    { id: 'good', name: 'Хорошее' },
    { id: 'fair', name: 'Среднее' }
  ];

  /* Пороги. Подобраны на проверочной выборке (ml/README.md). */
  var T = {
    reject: 0.5,      // вероятность «не одежда» / «головной убор», с которой отказываем
    underwear: 0.65,  // для белья выше: ложный отказ обиднее, чем пропуск — бельё всё равно увидит кассир
    unsure: 0.6,      // ниже — просим проверить категорию
    hintMin: 0.2,     // подсказка категории учитывается, если у неё хотя бы такая вероятность
    dark: 40,         // средняя яркость 0..255 (у обычных фото с телефона — от 77)
    bright: 246,
    flat: 9,          // разброс яркости: почти однотонный кадр (закрыт объектив, пустая стена); у фото вещей — от 18
    blur: 35          // дисперсия лапласиана на 112×112 (у резких фото — от 150, у смазанных — 2–70)
  };

  var DEFECTS = [
    { reason: 'Пятна на ткани', advice: 'Постирайте вещь и отсканируйте снова — после чистки она может пройти оценку.' },
    { reason: 'Дыра или разошедшийся шов', advice: 'Небольшой ремонт в ателье часто возвращает вещи ценность. Можно сдать после ремонта.' }
  ];

  function categories() { return (global.SS_DATA && global.SS_DATA.categories) || []; }
  function catById(id) { return categories().filter(function (c) { return c.id === id; })[0] || null; }

  /** Баллы за вещь по категории и состоянию. Используется и в интерфейсе. */
  function pointsFor(category, conditionId) {
    if (conditionId === 'excellent') return category.max;
    if (conditionId === 'fair') return category.min;
    return Math.round((category.min + category.max) / 2 / 50) * 50;
  }

  /* ---------- Фоновый поток с моделью ---------- */
  var worker = null, seq = 0, waiting = {}, readyPromise = null;
  function getWorker() {
    if (worker) return worker;
    worker = new Worker('ai-worker.js');
    worker.onmessage = function (e) {
      var m = e.data || {}, w;
      if (m.type === 'result' || m.type === 'error') {
        w = waiting[m.id];
        if (!w) return;
        delete waiting[m.id];
        if (m.type === 'result') w.resolve(m); else w.reject(new Error(m.message));
      }
    };
    worker.onerror = function (e) {
      Object.keys(waiting).forEach(function (k) { waiting[k].reject(new Error(e.message || 'worker')); delete waiting[k]; });
      worker = null; readyPromise = null;
    };
    return worker;
  }
  /** Начать загрузку модели заранее (при открытии сканера). Ошибки не пробрасываются. */
  function warmup() {
    if (readyPromise) return readyPromise;
    readyPromise = new Promise(function (resolve) {
      try {
        var w = getWorker(), done = function (e) {
          if (e.data && (e.data.type === 'ready' || (e.data.type === 'error' && e.data.id === null))) {
            w.removeEventListener('message', done); resolve(e.data.type === 'ready');
          }
        };
        w.addEventListener('message', done);
        w.postMessage({ type: 'warmup' });
      } catch (err) { resolve(false); }
    });
    readyPromise.then(function (ok) { if (!ok) readyPromise = null; });
    return readyPromise;
  }
  function classify(rgb) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      waiting[id] = { resolve: resolve, reject: reject };
      try { getWorker().postMessage({ type: 'run', id: id, rgb: rgb, tta: true }, [rgb.buffer]); }
      catch (err) { delete waiting[id]; reject(err); }
    });
  }

  /* ---------- Подготовка кадра ---------- */
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('image')); };
      im.src = src;
    });
  }
  function draw(src, w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    return c;
  }
  /* Кадр 3:4 сжимается в квадрат 224×224 — так же готовились фото при обучении. Уменьшаем в два шага, чтобы не было ряби. */
  function pixels(im) {
    var mid = draw(im, SIZE * 2, SIZE * 2), small = draw(mid, SIZE, SIZE);
    var d = small.getContext('2d').getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE;
    var rgb = new Float32Array(n * 3), gray = new Float32Array(n), i;
    for (i = 0; i < n; i++) {
      rgb[i * 3] = d[i * 4]; rgb[i * 3 + 1] = d[i * 4 + 1]; rgb[i * 3 + 2] = d[i * 4 + 2];
      gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    }
    return { rgb: rgb, gray: gray };
  }

  /** Яркость, разброс и резкость кадра (дисперсия лапласиана на 112×112). */
  function quality(gray) {
    var S = SIZE / 2, g = new Float32Array(S * S), x, y, i, sum = 0, sq = 0, n = S * S;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      i = (2 * y) * SIZE + 2 * x;
      g[y * S + x] = (gray[i] + gray[i + 1] + gray[i + SIZE] + gray[i + SIZE + 1]) / 4;
    }
    for (i = 0; i < n; i++) { sum += g[i]; sq += g[i] * g[i]; }
    var mean = sum / n, std = Math.sqrt(Math.max(sq / n - mean * mean, 0)), ls = 0, ls2 = 0, m = 0, v;
    for (y = 1; y < S - 1; y++) for (x = 1; x < S - 1; x++) {
      i = y * S + x;
      v = g[i - S] + g[i + S] + g[i - 1] + g[i + 1] - 4 * g[i];
      ls += v; ls2 += v * v; m++;
    }
    return { mean: mean, std: std, sharp: ls2 / m - (ls / m) * (ls / m) };
  }

  function photoProblem(q) {
    if (q.mean < T.dark) return { reason: 'Фото слишком тёмное', advice: 'Включите свет или вспышку и сфотографируйте вещь ещё раз.' };
    if (q.mean > T.bright) return { reason: 'Фото пересвечено', advice: 'Уберите вещь из-под яркого света или выключите вспышку и переснимите.' };
    if (q.std < T.flat) return { reason: 'На фото не видно вещи', advice: 'Положите вещь целиком в рамку на ровную поверхность и переснимите.' };
    if (q.sharp < T.blur) return { reason: 'Фото смазано', advice: 'Держите телефон неподвижно, дождитесь фокуса и сфотографируйте ещё раз.' };
    return null;
  }

  /* ---------- Решение по вероятностям ---------- */
  function decide(probs, classes, opts) {
    var p = {}, i, best = null;
    for (i = 0; i < classes.length; i++) p[classes[i]] = probs[i];
    var byCat = {};
    Object.keys(TYPES).forEach(function (t) {
      var c = TYPES[t].cat;
      if (c && p[t] != null) byCat[c] = (byCat[c] || 0) + p[t];
    });
    var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
    var ranked = classes.slice().sort(function (a, b) { return p[b] - p[a]; });
    var top = ranked[0], pct = function (x) { return Math.max(1, Math.min(99, Math.round(x * 100))); };

    function reject(kind, reason, advice, conf) {
      return { accepted: false, kind: kind, typeId: top, type: TYPES[top] ? TYPES[top].name : '', categoryId: null, category: TYPES[top] ? TYPES[top].name : 'Вещь',
               reason: reason, advice: advice, confidence: pct(conf) };
    }
    if (top === 'other' && p.other >= T.reject)
      return reject('notclothing', 'Не похоже на одежду', 'Сфотографируйте одну вещь целиком: положите её на ровную поверхность так, чтобы она заняла почти всю рамку.', p.other);
    if (top === 'underwear' && p.underwear >= T.underwear)
      return reject('underwear', 'Бельё и купальники не принимаем', 'Это правило для всех магазинов — из соображений гигиены. Сдайте другую вещь: одежду, обувь или сумку.', p.underwear);
    if (top === 'hat' && p.hat >= T.reject)
      return reject('hat', 'Головные уборы пока не принимаем', 'Принимаем одежду, обувь и сумки. Список категорий — на главном экране.', p.hat);

    var cat = cats[0];
    if (opts.hint && byCat[opts.hint] != null && opts.hint !== cat && byCat[cat] < T.unsure && byCat[opts.hint] >= T.hintMin) cat = opts.hint;
    for (i = 0; i < ranked.length; i++) if (TYPES[ranked[i]] && TYPES[ranked[i]].cat === cat) { best = ranked[i]; break; }
    var c = catById(cat) || { id: cat, name: cat, single: cat, min: 0, max: 0 };
    var conf = byCat[cat];
    var alternatives = ranked.filter(function (t) { return t !== best && TYPES[t] && TYPES[t].cat && p[t] >= 0.04; }).slice(0, 3)
      .map(function (t) { return { typeId: t, type: TYPES[t].name, categoryId: TYPES[t].cat, p: pct(p[t]) }; });

    if (opts.forceReject) {
      var d = DEFECTS[Math.floor(Math.random() * DEFECTS.length)];
      return { accepted: false, kind: 'defect', typeId: best, type: TYPES[best].name, categoryId: cat, category: TYPES[best].name, reason: d.reason, advice: d.advice, confidence: pct(conf) };
    }
    var cond = CONDITIONS[1];
    return {
      accepted: true,
      typeId: best,
      type: TYPES[best].name,
      category: TYPES[best].name,
      categoryId: cat,
      group: c.name,
      brand: '',
      conditionId: cond.id,
      condition: cond.name,
      points: pointsFor(c, cond.id),
      confidence: pct(Math.min(conf, 0.99)),
      unsure: byCat[cat] < T.unsure,
      alternatives: alternatives
    };
  }

  /** Ответ для другого типа вещи — когда покупатель исправил распознавание. */
  function withType(result, typeId, conditionId) {
    var t = TYPES[typeId], c = t && catById(t.cat);
    if (!c) return result;
    var cond = CONDITIONS.filter(function (x) { return x.id === (conditionId || result.conditionId); })[0] || CONDITIONS[1];
    var r = {}, k;
    for (k in result) if (Object.prototype.hasOwnProperty.call(result, k)) r[k] = result[k];
    r.typeId = typeId; r.type = t.name; r.category = t.name; r.categoryId = c.id; r.group = c.name;
    r.conditionId = cond.id; r.condition = cond.name; r.points = pointsFor(c, cond.id);
    r.corrected = r.corrected || typeId !== result.typeId;
    return r;
  }

  function analyzeItem(photo, options) {
    var opts = options || {};
    if (!photo || typeof photo !== 'string') return Promise.reject(new TypeError('analyzeItem: нужно фото (dataURL)'));
    var started = Date.now();
    return loadImage(photo).then(function (im) {
      var px = pixels(im), q = quality(px.gray), bad = photoProblem(q);
      if (bad) return { accepted: false, kind: 'photo', typeId: null, type: '', categoryId: null, category: 'Фото', reason: bad.reason, advice: bad.advice, confidence: 0, quality: q };
      return classify(px.rgb).then(function (m) {
        var r = decide(m.probs, m.classes, opts);
        r.ms = m.ms;
        r.quality = q;
        return r;
      });
    }).then(function (r) {
      // Не показываем результат мгновеннее 0,9 с — иначе анимация сканера мелькает.
      var rest = 900 - (Date.now() - started);
      return rest > 0 ? new Promise(function (res) { setTimeout(function () { res(r); }, rest); }) : r;
    });
  }

  /* Типы, доступные для ручного выбора, по категориям приложения. */
  function typesByCategory() {
    var out = {};
    Object.keys(TYPES).forEach(function (t) {
      var c = TYPES[t].cat;
      if (c) (out[c] = out[c] || []).push({ typeId: t, type: TYPES[t].name });
    });
    return out;
  }

  global.analyzeItem = analyzeItem;
  global.SS_AI = {
    analyzeItem: analyzeItem, warmup: warmup, pointsFor: pointsFor, withType: withType,
    conditions: CONDITIONS, types: TYPES, typesByCategory: typesByCategory,
    _decide: decide, _quality: quality, _thresholds: T
  };
})(window);
