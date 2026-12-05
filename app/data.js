/*
 * StockSwap — демо-данные приложения.
 * Всё, что в продакшене придёт с сервера, лежит здесь: каталог, дропы, магазины, сиды состояния.
 * Фото — плейсхолдеры с Unsplash (лицензия Unsplash), заменяются файлами в ../assets/img/.
 */
window.SS_DATA = (function () {
  'use strict';

  var IMG = '../assets/img/';
  function img(name) { return { s: IMG + name + '-s.webp', l: IMG + name + '-l.webp' }; }
  var DAY = 864e5;

  var config = {
    supportPhone: '+77000000000'
  };

  var rules = {
    rate: 1.5,          // 1 балл = 1,5 ₸ на Полке
    maxShare: 0.4,      // баллы покрывают до 40% цены
    weeklyLimit: 5,     // вещей в неделю
    depositShare: 0.2,  // депозит брони
    illiquid: { start: 25, now: 16, goal: 10 }
  };

  /* Категории приёма. Тип вещи определяет модель (app/ai.js → TYPES), категория даёт диапазон баллов.
     demo — фото для «Демо-фото» в сканере: одна вещь целиком, как при настоящем скане. */
  var categories = [
    {
      id: 'jeans', name: 'Джинсы и брюки', single: 'Джинсы, брюки', min: 800, max: 1800, img: img('cat-jeans'), demo: img('cat-jeans'),
      accept: ['Джинсы, брюки, шорты', 'Целые швы, молнии и пуговицы', 'Потёртости — только задуманные дизайном'],
      reject: ['Пятна краски, масла, чернил', 'Дыры и разошедшиеся швы', 'Растянутые колени и сильная катышковость']
    },
    {
      id: 'outer', name: 'Верхняя одежда', single: 'Верхняя одежда', min: 1000, max: 2500, img: img('cat-outer'), demo: img('drop-trench'),
      accept: ['Пальто, тренчи, куртки, пуховики, пиджаки', 'Рабочие молнии и все пуговицы', 'Чистая подкладка без разрывов'],
      reject: ['Пятна и следы реагентов', 'Сломанная молния', 'Вылезающий пух и разрывы']
    },
    {
      id: 'knit', name: 'Свитеры и худи', single: 'Свитер, худи', min: 500, max: 1200, img: img('cat-knit'), demo: img('ex-turtleneck'),
      accept: ['Свитеры, кардиганы, водолазки, худи, свитшоты', 'Ровная вязка без затяжек', 'Сохранённая форма манжет'],
      reject: ['Дыры от моли и затяжки', 'Сильные катышки', 'Свалявшаяся шерсть']
    },
    {
      id: 'tees', name: 'Футболки и топы', single: 'Футболка, топ', min: 300, max: 600, img: img('cat-tees'), demo: img('cat-tees'),
      accept: ['Футболки, лонгсливы, поло, топы', 'Яркий цвет без выгорания', 'Принт без трещин'],
      reject: ['Пятна под мышками', 'Растянутый ворот', 'Дыры и следы отбеливателя']
    },
    {
      id: 'shirts', name: 'Рубашки', single: 'Рубашка', min: 400, max: 900, img: img('shelf-dotshirt'), demo: img('shelf-dotshirt'),
      accept: ['Рубашки и блузки', 'Все пуговицы на месте', 'Чистые воротник и манжеты'],
      reject: ['Пятна на воротнике и манжетах', 'Дыры и разошедшиеся швы', 'Выгоревшая ткань']
    },
    {
      id: 'dresses', name: 'Платья и юбки', single: 'Платье, юбка', min: 500, max: 1400, img: img('shelf-denimdress'), demo: img('shelf-denimdress'),
      accept: ['Платья, юбки, комбинезоны', 'Целые молнии и застёжки', 'Подол без разрывов'],
      reject: ['Пятна и следы косметики', 'Дыры, затяжки, разошедшиеся швы', 'Сильная катышковость']
    },
    {
      id: 'shoes', name: 'Обувь', single: 'Обувь', min: 600, max: 1500, img: img('cat-shoes'), demo: img('cat-shoes'),
      accept: ['Кроссовки, ботинки, туфли', 'Пара, обе в одном состоянии', 'Целая подошва и стельки'],
      reject: ['Отклеенная подошва', 'Сломанный каблук', 'Сильный износ пятки']
    },
    {
      id: 'bags', name: 'Сумки', single: 'Сумка', min: 500, max: 1500, img: img('cat-bags'), demo: img('cat-bags'),
      accept: ['Сумки, рюкзаки, шоперы', 'Рабочая фурнитура и замки', 'Чистая подкладка'],
      reject: ['Порванные ручки', 'Облезающая экокожа', 'Пятна внутри и снаружи']
    }
  ];

  var notAccepted = ['Нижнее бельё и носки', 'Купальники', 'Головные уборы и аксессуары', 'Вещи с пятнами и дырами'];

  /* Боксы приёма в Актобе: три торговых центра. Этаж, место бокса и часы — демо, уточните.
     km — демо-расстояние до покупателя (в продакшене — по геолокации). */
  var stores = [
    { id: 'keruen-city', city: 'Актобе', name: 'ТРЦ Keruen City', short: 'Keruen City', address: 'ул. Маметовой, 4', spot: '1 этаж, у кассы', hours: '10:00–22:00', km: 1.4 },
    { id: 'city-sc', city: 'Актобе', name: 'ТЦ CITY Shopping Center', short: 'CITY', address: '12-й мкр., 21Л', spot: '1 этаж, у кассы', hours: '10:00–22:00', km: 2.6 },
    { id: 'aqtobe-mall', city: 'Актобе', name: 'ТРК Aqtobe Mall', short: 'Aqtobe Mall', address: 'пр. Санкибай батыра, 14Д', spot: '2 этаж, у кассы', hours: '10:00–22:00', km: 3.2, isNew: true }
  ];

  var cities = ['Актобе'];
  /* Карта города для экрана «Магазины» (OpenStreetMap, без меток). */
  var cityMap = { name: 'Актобе', bbox: '57.1300,50.2500,57.2800,50.3150' };

  var drops = [
    { id: 'trench', name: 'Тренч песочный', price: 15900, threshold: 15, count: 14, votes: 212, img: img('drop-trench'), alt: 'Песочный тренч с поясом', note: 'Хлопок с водоотталкивающей пропиткой. Пояс, двубортная застёжка.' },
    { id: 'hoodie', name: 'Худи оверсайз', price: 9900, threshold: 20, count: 20, votes: 348, img: img('drop-hoodie'), alt: 'Серое худи оверсайз, вид со спины', note: 'Плотный футер 380 г/м², свободный крой, спущенное плечо.' },
    { id: 'skirt', name: 'Юбка плиссе', price: 8900, threshold: 15, count: 9, votes: 131, img: img('drop-skirt'), alt: 'Светлая юбка плиссе в движении', note: 'Длина миди, мягкая плиссировка, эластичный пояс.' },
    { id: 'shirt', name: 'Рубашка льняная', price: 9900, threshold: 15, count: 12, votes: 164, img: img('drop-shirt'), alt: 'Голубая льняная рубашка на стуле', note: '100% лён, свободный крой, перламутровые пуговицы.' }
  ];
  var dropWindowMs = (38 * 60 + 22) * 60 * 1000; // 1д 14ч 22м

  var archive = [
    {
      title: 'Дроп №0 · Пилот', date: 'Октябрь 2026',
      items: [
        { name: 'Кардиган оверсайз', img: img('arch-knit'), result: 'Привезли · 32 шт.', ok: true },
        { name: 'Пальто белое', img: img('arch-coat'), result: 'Привезли · 24 шт.', ok: true },
        { name: 'Джинсы прямые', img: img('arch-jeans'), result: '11 / 20 — депозиты вернули', ok: false }
      ]
    }
  ];

  var shelfCategories = [
    { id: 'outer', name: 'Верхняя одежда' },
    { id: 'shirts', name: 'Рубашки' },
    { id: 'dresses', name: 'Платья и комбинезоны' },
    { id: 'trousers', name: 'Брюки и шорты' },
    { id: 'knit', name: 'Трикотаж' },
    { id: 'tees', name: 'Футболки' },
    { id: 'bags', name: 'Сумки' }
  ];
  var priceRanges = [
    { id: 'p1', name: 'До 5 000 ₸', min: 0, max: 5000 },
    { id: 'p2', name: '5 000–10 000 ₸', min: 5000, max: 10000 },
    { id: 'p3', name: '10 000–20 000 ₸', min: 10000, max: 20000 },
    { id: 'p4', name: 'От 20 000 ₸', min: 20000, max: Infinity }
  ];
  var sorts = [
    { id: 'rec', name: 'Рекомендуем' },
    { id: 'cheap', name: 'Сначала дешевле' },
    { id: 'expensive', name: 'Сначала дороже' },
    { id: 'old', name: 'Дольше всех на Полке' }
  ];

  function shelfItem(id, name, price, cat, sizes, available, storeId, days, composition, alt, rank) {
    return {
      id: id, name: name, price: price, cat: cat, sizes: sizes, available: available, store: storeId, days: days,
      composition: composition, alt: alt, rank: rank,
      img: img('shelf-' + id), detail: img('shelf-' + id + '-d')
    };
  }
  var shelf = [
    shelfItem('bomber', 'Бомбер терракотовый', 12900, 'outer', ['XS', 'S', 'M', 'L', 'XL'], ['S', 'M', 'L'], 'keruen-city', 112, 'Полиэстер 100%. Подкладка — вискоза.', 'Терракотовый бомбер на вешалке', 1),
    shelfItem('leather', 'Косуха чёрная', 24900, 'outer', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M'], 'aqtobe-mall', 140, 'Экокожа. Подкладка — вискоза 100%.', 'Чёрная кожаная косуха на белой ткани', 2),
    shelfItem('denimdress', 'Платье-рубашка деним', 11900, 'dresses', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M'], 'city-sc', 98, 'Хлопок 100%.', 'Джинсовое платье-рубашка на модели', 3),
    shelfItem('joggers', 'Брюки-джоггеры пудровые', 8900, 'trousers', ['XS', 'S', 'M', 'L'], ['S', 'M', 'L'], 'city-sc', 121, 'Вискоза 70%, лён 30%.', 'Пудровые брюки-джоггеры на модели', 4),
    shelfItem('jumpsuit', 'Комбинезон хаки', 9900, 'dresses', ['XS', 'S', 'M', 'L'], ['S', 'M'], 'keruen-city', 105, 'Вискоза 100%.', 'Комбинезон цвета хаки с поясом', 5),
    shelfItem('poncho', 'Пончо вязаное', 10900, 'knit', ['ONE SIZE'], ['ONE SIZE'], 'aqtobe-mall', 133, 'Хлопок 80%, акрил 20%.', 'Вязаное пончо молочного цвета на вешалке', 6),
    shelfItem('backpack', 'Рюкзак кожаный', 19900, 'bags', ['ONE SIZE'], ['ONE SIZE'], 'aqtobe-mall', 147, 'Натуральная кожа. Подкладка — хлопок.', 'Коричневый кожаный рюкзак', 7),
    shelfItem('dotshirt', 'Рубашка деним в горошек', 7900, 'shirts', ['S', 'M', 'L', 'XL'], ['S', 'M', 'L', 'XL'], 'city-sc', 118, 'Хлопок 100%.', 'Джинсовая рубашка в мелкий горошек', 8),
    shelfItem('shorts', 'Шорты деним', 5900, 'trousers', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M', 'L'], 'keruen-city', 92, 'Хлопок 100%.', 'Светлые джинсовые шорты', 9),
    shelfItem('tote', 'Сумка-шопер', 4900, 'bags', ['ONE SIZE'], ['ONE SIZE'], 'city-sc', 101, 'Плотный крафт, ручки — хлопок.', 'Шопер из крафта на сером фоне', 10),
    shelfItem('tee', 'Футболка меланж', 3900, 'tees', ['S', 'M', 'L', 'XL'], ['M', 'L', 'XL'], 'keruen-city', 96, 'Хлопок 95%, эластан 5%.', 'Голубая футболка меланж на вешалке', 11)
  ];

  var stories = [
    {
      id: 'drop1', label: 'Дроп №1', cover: img('drop-trench'),
      slides: [
        { img: img('drop-trench'), kicker: 'Дроп №1', title: 'Голосование открыто', text: 'Тренч, худи, юбка плиссе и льняная рубашка. Бронь — с депозитом 20%.', cta: { label: 'Смотреть дропы', href: '#/drops' } },
        { img: img('drop-hoodie'), kicker: 'Порог набран', title: 'Худи оверсайз', text: '20 / 20 броней — партия заказана. Выдача через 14–18 дней.', cta: { label: 'Смотреть дропы', href: '#/drops' } }
      ]
    },
    {
      id: 'howto', label: 'Как сдать', cover: img('story-howto'),
      slides: [
        { img: img('story-howto'), kicker: 'Шаг 01', title: 'Сфотографируй', text: 'Положи вещь на ровную поверхность — так AI точнее оценит состояние.' },
        { img: img('cat-knit'), kicker: 'Шаг 02', title: 'AI оценит в баллы', text: 'Категория, бренд, состояние — и сумма баллов за пару секунд.' },
        { img: img('sell'), kicker: 'Шаг 03', title: 'Сдай в бокс у кассы', text: 'Покажи код кассиру. Баллы придут после проверки.', cta: { label: 'Сканировать вещь', href: '#/scan' } }
      ]
    },
    {
      id: 'shelf', label: 'Полка −40%', cover: img('story-shelf'),
      slides: [
        { img: img('story-shelf'), kicker: 'Полка −40%', title: 'Здесь работают баллы', text: '1 балл = 1,5 ₸. Баллы покрывают до 40% цены вещи.', cta: { label: 'На Полку', href: '#/shelf' } },
        { img: img('shelf-leather'), kicker: '×1,5', title: 'Косуха чёрная', text: '24 900 ₸ — или 14 940 ₸ с баллами.', cta: { label: 'Смотреть', href: '#/product/leather' } }
      ]
    },
    {
      id: 'store', label: 'Новый магазин', cover: img('story-store'),
      slides: [
        { img: img('story-store'), kicker: 'Актобе', title: 'Новый бокс приёма', text: 'ТРК Aqtobe Mall, пр. Санкибай батыра, 14Д. 2 этаж, у кассы. Ежедневно 10:00–22:00.', cta: { label: 'Все магазины', href: '#/stores' } }
      ]
    }
  ];

  var onboarding = [
    { img: img('sell'), num: '01', title: 'Сдай', text: 'Сфотографируй старую вещь — AI оценит её за пару секунд. Отнеси в бокс у кассы — в Keruen City, CITY или Aqtobe Mall.' },
    { img: img('onb-2'), num: '02', title: 'Получи баллы', text: 'Баллы тратятся на Полке −40%: 1 балл = 1,5 ₸, до 40% цены вещи.' },
    { img: img('onb-3'), num: '03', title: 'Выбирай дропы', text: 'Голосуй, какие модели привезти, и бронируй с депозитом 20%.' }
  ];

  var exchange = {
    store: 'ТРЦ Keruen City',
    illiquid: 18,
    items: [
      {
        id: 'ex-sweatshirt', name: 'Свитшот белый', qty: 21, days: 140, price: 8900, img: img('ex-sweatshirt'),
        offers: [
          { type: 'transfer', city: 'Актобе', partner: 'ТРК Aqtobe Mall', chance: 84, note: 'Свитшоты там уходят за 16 дней', best: true },
          { type: 'swap', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 66, note: 'Обмен на 18 пар прямых джинсов' },
          { type: 'buy', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 58, note: 'Выкуп партии по цене закупки' }
        ]
      },
      {
        id: 'ex-turtleneck', name: 'Водолазка голубая', qty: 14, days: 112, price: 6900, img: img('ex-turtleneck'),
        offers: [
          { type: 'transfer', city: 'Актобе', partner: 'ТРК Aqtobe Mall', chance: 71, note: 'Высокий спрос на базовый трикотаж' },
          { type: 'swap', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 79, note: 'Обмен на 12 футболок оверсайз', best: true },
          { type: 'buy', city: 'Актобе', partner: 'Магазин-партнёр, ТРК Aqtobe Mall', chance: 52, note: 'Выкуп со скидкой 10%' }
        ]
      },
      {
        id: 'ex-blouse', name: 'Блузка с бантом', qty: 9, days: 131, price: 9900, img: img('ex-blouse'),
        offers: [
          { type: 'transfer', city: 'Актобе', partner: 'ТЦ CITY Shopping Center', chance: 63, note: 'Офисный стиль в топе продаж' },
          { type: 'swap', city: 'Актобе', partner: 'Магазин-партнёр, ТРК Aqtobe Mall', chance: 58, note: 'Обмен на 7 юбок миди' },
          { type: 'buy', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 74, note: 'Готовы выкупить всю партию', best: true }
        ]
      },
      {
        id: 'ex-tote', name: 'Сумка-тоут чёрная', qty: 7, days: 96, price: 14900, img: img('ex-tote'),
        offers: [
          { type: 'transfer', city: 'Актобе', partner: 'ТРК Aqtobe Mall', chance: 69, note: 'Новый магазин — пустая полка аксессуаров', best: true },
          { type: 'swap', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 55, note: 'Обмен на 9 рюкзаков' },
          { type: 'buy', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 47, note: 'Выкуп со скидкой 15%' }
        ]
      },
      {
        id: 'ex-bag', name: 'Сумка кроко', qty: 5, days: 103, price: 17900, img: img('ex-bag'),
        offers: [
          { type: 'transfer', city: 'Актобе', partner: 'ТРК Aqtobe Mall', chance: 77, note: 'Модель в вишлистах 120 покупателей', best: true },
          { type: 'swap', city: 'Актобе', partner: 'Магазин-партнёр, ТЦ CITY Shopping Center', chance: 61, note: 'Обмен на 5 шоперов' },
          { type: 'buy', city: 'Актобе', partner: 'Магазин-партнёр, ТРК Aqtobe Mall', chance: 49, note: 'Выкуп по цене закупки' }
        ]
      }
    ]
  };

  var faq = [
    { q: 'Что такое баллы?', a: 'Баллы начисляются за сданные вещи. Тратить их можно только на Полке −40%: 1 балл = 1,5 ₸, баллы покрывают до 40% цены. Баллы действуют 12 месяцев.' },
    { q: 'Какие вещи можно сдать?', a: 'Джинсы, верхнюю одежду, свитеры, футболки, обувь и сумки — чистые, без пятен и дыр. Нижнее бельё и купальники не принимаем. Лимит — 5 вещей в неделю.' },
    { q: 'Как работает бронь в дропе?', a: 'Выберите размер и внесите депозит 20%. Когда модель набирает порог броней — обычно 15–20, — магазин заказывает партию. Остаток оплачиваете при выдаче.' },
    { q: 'Как вернуть депозит?', a: 'Ничего делать не нужно. Если модель не набрала порог за 2 дня, депозит автоматически вернётся на карту в течение 1 дня.' },
    { q: 'Сколько ждать дроп?', a: '14–18 дней после набора порога. Пришлём уведомление и QR-код для выдачи, когда вещь будет в магазине.' },
    { q: 'Когда дропы откроются для всех?', a: 'Когда неликвид сети упадёт до 10%. Сейчас — 16%, на старте было 25%. Каждая сданная вещь и покупка на Полке приближают запуск.' }
  ];

  /* Начальное состояние демо: баланс 1 800 = история ниже. */
  function seed(now) {
    return {
      v: 1,
      onboarded: false,
      user: null,
      city: 'Актобе',
      points: 1800,
      history: [
        { id: 'h1', type: 'credit', amount: 600, title: 'Футболка · Отличное', note: 'ТРЦ Keruen City', at: now - 1 * DAY },
        { id: 'h2', type: 'credit', amount: 1300, title: 'Джинсы · Хорошее', note: 'ТРЦ Keruen City', at: now - 3 * DAY },
        { id: 'h3', type: 'debit', amount: 950, title: 'Полка −40%: Сумка-шопер', note: 'ТЦ CITY Shopping Center', at: now - 10 * DAY },
        { id: 'h4', type: 'credit', amount: 850, title: 'Свитер · Хорошее', note: 'ТЦ CITY Shopping Center', at: now - 14 * DAY }
      ],
      weekly: { key: null, count: 2 },
      items: [
        { id: 'i1', cat: 'tees', category: 'Футболка', brand: 'Uniqlo', condition: 'Отличное', points: 600, photo: img('cat-tees').s, status: 'credited', store: 'keruen-city', code: '318274', at: now - 1 * DAY },
        { id: 'i2', cat: 'jeans', category: 'Джинсы', brand: 'Levi’s', condition: 'Хорошее', points: 1300, photo: img('cat-jeans').s, status: 'credited', store: 'keruen-city', code: '904152', at: now - 3 * DAY },
        { id: 'i3', cat: 'knit', category: 'Свитер', brand: 'Massimo Dutti', condition: 'Хорошее', points: 850, photo: img('cat-knit').s, status: 'credited', store: 'city-sc', code: '552781', at: now - 14 * DAY }
      ],
      drops: drops.reduce(function (acc, d) { acc[d.id] = { count: d.count, votes: d.votes, voted: false }; return acc; }, {}),
      dropsDeadline: now + dropWindowMs,
      dropsDemo: false,
      bookings: [
        { id: 'b0', dropId: null, name: 'Кардиган оверсайз', img: img('arch-knit').s, size: 'M', price: 12900, deposit: 2580, rest: 10320, status: 'ready', code: 'SSK7M2Q', store: 'keruen-city', at: now - 20 * DAY }
      ],
      reserved: [],
      storiesSeen: {},
      notifications: [
        { id: 'n1', title: 'Порог набран', text: 'Худи оверсайз: 20 / 20 броней — партия заказана.', at: now - 2 * 3600e3, read: false, href: '#/drops' },
        { id: 'n2', title: 'Баллы начислены', text: '+600 баллов за футболку. Баланс — 1 800 баллов.', at: now - 1 * DAY, read: false, href: '#/history' },
        { id: 'n3', title: 'Новый бокс в Aqtobe Mall', text: 'Принимаем вещи на 2 этаже, у кассы. Ежедневно 10:00–22:00.', at: now - 3 * DAY, read: true, href: '#/stores' }
      ],
      notif: { drops: true, threshold: true, points: true, shelf: false },
      exchange: {}
    };
  }

  return {
    config: config, rules: rules, categories: categories, notAccepted: notAccepted, stores: stores, cities: cities, cityMap: cityMap,
    drops: drops, dropWindowMs: dropWindowMs, archive: archive, shelf: shelf, shelfCategories: shelfCategories,
    priceRanges: priceRanges, sorts: sorts, stories: stories, onboarding: onboarding, exchange: exchange, faq: faq,
    seed: seed, img: img
  };
})();
