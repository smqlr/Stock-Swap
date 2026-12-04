/*
 * StockSwap — оценка вещи по фото.
 *
 * analyzeItem(photo, options) → Promise<Result>
 *   photo    — dataURL (image/jpeg) кадра 3:4 с камеры или из галереи;
 *   options  — { hint: 'jeans' | 'outer' | … } — подсказка категории (например, из экрана категории).
 *
 * Сейчас функция замокана: возвращает правдоподобный случайный результат через ~1,2 с.
 * Чтобы подключить vision-API, замените тело analyzeItem на запрос к своему бэкенду
 * и верните объект того же формата (см. пример ниже). Остальной код приложения менять не нужно.
 *
 *   Result (принято):    { accepted: true,  categoryId, category, brand, conditionId, condition, points, confidence }
 *   Result (не принято): { accepted: false, categoryId, category, reason, advice, confidence }
 *
 * Пример интеграции:
 *   return fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' },
 *                                  body: JSON.stringify({ image: photo }) }).then(r => r.json());
 */
(function (global) {
  'use strict';

  var DELAY_MS = 1200;

  var BRANDS = {
    jeans: ['Levi’s', 'Mango', 'Gloria Jeans', 'Uniqlo', 'Без бренда'],
    outer: ['Massimo Dutti', 'Mango', 'Uniqlo', 'Reserved', 'Без бренда'],
    knit: ['Uniqlo', 'Massimo Dutti', 'Mango', 'Lime', 'Без бренда'],
    tees: ['Uniqlo', 'Lime', 'Reserved', 'Gloria Jeans', 'Без бренда'],
    shoes: ['Ecco', 'Reserved', 'Mango', 'Без бренда'],
    bags: ['Mango', 'Lime', 'Massimo Dutti', 'Без бренда']
  };

  var CONDITIONS = [
    { id: 'excellent', name: 'Отличное', weight: 35 },
    { id: 'good', name: 'Хорошее', weight: 45 },
    { id: 'fair', name: 'Среднее', weight: 20 }
  ];

  var REJECTS = [
    { reason: 'Пятна на ткани', advice: 'Постирайте вещь и отсканируйте снова — после чистки она может пройти оценку.' },
    { reason: 'Дыра или разошедшийся шов', advice: 'Небольшой ремонт в ателье часто возвращает вещи ценность. Можно сдать после ремонта.' },
    { reason: 'Сильный износ ткани', advice: 'Такие вещи лучше отдать на переработку — адреса пунктов есть в разделе «Поддержка».' }
  ];

  var REJECT_RATE = 0.1;

  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function weighted(list) {
    var total = list.reduce(function (s, x) { return s + x.weight; }, 0), r = Math.random() * total;
    for (var i = 0; i < list.length; i++) { r -= list[i].weight; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  /** Баллы за вещь по категории и состоянию. Используется и в интерфейсе. */
  function pointsFor(category, conditionId) {
    if (conditionId === 'excellent') return category.max;
    if (conditionId === 'fair') return category.min;
    return Math.round((category.min + category.max) / 2 / 50) * 50;
  }

  function mock(options) {
    var cats = (global.SS_DATA && global.SS_DATA.categories) || [];
    var cat = null;
    if (options && options.hint) cat = cats.filter(function (c) { return c.id === options.hint; })[0] || null;
    if (!cat) cat = pick(cats);
    var confidence = 88 + Math.floor(Math.random() * 11);
    var forceReject = options && options.forceReject;
    if (forceReject || Math.random() < REJECT_RATE) {
      var rj = pick(REJECTS);
      return { accepted: false, categoryId: cat.id, category: cat.single, reason: rj.reason, advice: rj.advice, confidence: confidence };
    }
    var cond = weighted(CONDITIONS);
    return {
      accepted: true,
      categoryId: cat.id,
      category: cat.single,
      brand: pick(BRANDS[cat.id] || ['Без бренда']),
      conditionId: cond.id,
      condition: cond.name,
      points: pointsFor(cat, cond.id),
      confidence: confidence
    };
  }

  function analyzeItem(photo, options) {
    return new Promise(function (resolve, reject) {
      if (!photo || typeof photo !== 'string') { reject(new TypeError('analyzeItem: нужно фото (dataURL)')); return; }
      setTimeout(function () { resolve(mock(options || {})); }, DELAY_MS);
    });
  }

  global.analyzeItem = analyzeItem;
  global.SS_AI = { analyzeItem: analyzeItem, pointsFor: pointsFor, conditions: CONDITIONS };
})(window);
