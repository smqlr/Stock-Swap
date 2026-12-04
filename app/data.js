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
    kaspiUrl: 'https://kaspi.kz/shop/',
    telegramBot: '',              // например 'stockswap_bot'
    supportTelegram: 'https://t.me/',
    supportPhone: '+77000000000'
  };

  var rules = {
    rate: 1.5,          // 1 балл = 1,5 ₸ на Полке
    maxShare: 0.4,      // баллы покрывают до 40% цены
    weeklyLimit: 5,     // вещей в неделю
    depositShare: 0.2,  // депозит брони
    illiquid: { start: 25, now: 16, goal: 10 }
  };

  var categories = [
    {
      id: 'jeans', name: 'Джинсы', single: 'Джинсы', min: 800, max: 1800, img: img('cat-jeans'),
      accept: ['Прямые, скинни, мом, клёш', 'Целые швы, молнии и пуговицы', 'Потёртости — только задуманные дизайном'],
      reject: ['Пятна краски, масла, чернил', 'Дыры и разошедшиеся швы', 'Растянутые колени и сильная катышковость']
    },
    {
      id: 'outer', name: 'Верхняя одежда', single: 'Верхняя одежда', min: 1000, max: 2500, img: img('cat-outer'),
      accept: ['Пальто, тренчи, куртки, пуховики', 'Рабочие молнии и все пуговицы', 'Чистая подкладка без разрывов'],
      reject: ['Пятна и следы реагентов', 'Сломанная молния', 'Вылезающий пух и разрывы']
    },
    {
      id: 'knit', name: 'Свитеры', single: 'Свитер', min: 500, max: 1200, img: img('cat-knit'),
      accept: ['Свитеры, кардиганы, водолазки', 'Ровная вязка без затяжек', 'Сохранённая форма манжет'],
      reject: ['Дыры от моли и затяжки', 'Сильные катышки', 'Свалявшаяся шерсть']
    },
    {
      id: 'tees', name: 'Футболки', single: 'Футболка', min: 300, max: 600, img: img('cat-tees'),
      accept: ['Футболки, лонгсливы, поло', 'Яркий цвет без выгорания', 'Принт без трещин'],
      reject: ['Пятна под мышками', 'Растянутый ворот', 'Дыры и следы отбеливателя']
    },
    {
      id: 'shoes', name: 'Обувь', single: 'Обувь', min: 600, max: 1500, img: img('cat-shoes'),
      accept: ['Кроссовки, ботинки, туфли', 'Пара, обе в одном состоянии', 'Целая подошва и стельки'],
      reject: ['Отклеенная подошва', 'Сломанный каблук', 'Сильный износ пятки']
    },
    {
      id: 'bags', name: 'Сумки', single: 'Сумка', min: 500, max: 1500, img: img('cat-bags'),
      accept: ['Сумки, рюкзаки, шоперы', 'Рабочая фурнитура и замки', 'Чистая подкладка'],
      reject: ['Порванные ручки', 'Облезающая экокожа', 'Пятна внутри и снаружи']
    }
  ];

  var notAccepted = ['Нижнее бельё', 'Купальники', 'Вещи с пятнами и дырами'];

  var stores = [
    { id: 'mega-almaty', city: 'Алматы', name: 'ТРЦ Mega Alma-Ata', short: 'ТРЦ Mega', address: 'ул. Розыбакиева, 247А', spot: '1 этаж, у кассы', hours: '10:00–22:00', lat: 43.2016, lon: 76.8921, km: 1.2 },
    { id: 'dostyk', city: 'Алматы', name: 'ТРЦ Dostyk Plaza', short: 'Dostyk Plaza', address: 'мкр. Самал-2, 111', spot: '2 этаж, у кассы', hours: '10:00–22:00', lat: 43.2331, lon: 76.9566, km: 4.8 },
    { id: 'keruen', city: 'Астана', name: 'ТРЦ Keruen', short: 'Keruen', address: 'ул. Достык, 9', spot: '1 этаж, у кассы', hours: '10:00–22:00', lat: 51.1283, lon: 71.4246, km: 2.1 },
    { id: 'silkway', city: 'Астана', name: 'ТРЦ Mega Silk Way', short: 'Mega Silk Way', address: 'пр. Кабанбай батыра, 62', spot: '2 этаж, у кассы', hours: '10:00–22:00', lat: 51.0889, lon: 71.4068, km: 5.6 },
    { id: 'citymall', city: 'Караганда', name: 'ТРЦ City Mall', short: 'City Mall', address: 'ул. Бухар-жырау, 59/2', spot: '1 этаж, у кассы', hours: '10:00–22:00', lat: 49.8031, lon: 73.0881, km: 1.9 },
    { id: 'megaplanet', city: 'Шымкент', name: 'ТРЦ Mega Planet', short: 'Mega Planet', address: 'пр. Тауке хана, 35', spot: '1 этаж, у кассы', hours: '10:00–22:00', lat: 42.3169, lon: 69.5961, km: 3.4, isNew: true }
  ];

  var cities = ['Алматы', 'Астана', 'Караганда', 'Шымкент'];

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
    shelfItem('bomber', 'Бомбер терракотовый', 12900, 'outer', ['XS', 'S', 'M', 'L', 'XL'], ['S', 'M', 'L'], 'mega-almaty', 112, 'Полиэстер 100%. Подкладка — вискоза.', 'Терракотовый бомбер на вешалке', 1),
    shelfItem('leather', 'Косуха чёрная', 24900, 'outer', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M'], 'keruen', 140, 'Экокожа. Подкладка — вискоза 100%.', 'Чёрная кожаная косуха на белой ткани', 2),
    shelfItem('denimdress', 'Платье-рубашка деним', 11900, 'dresses', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M'], 'silkway', 98, 'Хлопок 100%.', 'Джинсовое платье-рубашка на модели', 3),
    shelfItem('joggers', 'Брюки-джоггеры пудровые', 8900, 'trousers', ['XS', 'S', 'M', 'L'], ['S', 'M', 'L'], 'citymall', 121, 'Вискоза 70%, лён 30%.', 'Пудровые брюки-джоггеры на модели', 4),
    shelfItem('jumpsuit', 'Комбинезон хаки', 9900, 'dresses', ['XS', 'S', 'M', 'L'], ['S', 'M'], 'mega-almaty', 105, 'Вискоза 100%.', 'Комбинезон цвета хаки с поясом', 5),
    shelfItem('poncho', 'Пончо вязаное', 10900, 'knit', ['ONE SIZE'], ['ONE SIZE'], 'megaplanet', 133, 'Хлопок 80%, акрил 20%.', 'Вязаное пончо молочного цвета на вешалке', 6),
    shelfItem('backpack', 'Рюкзак кожаный', 19900, 'bags', ['ONE SIZE'], ['ONE SIZE'], 'keruen', 147, 'Натуральная кожа. Подкладка — хлопок.', 'Коричневый кожаный рюкзак', 7),
    shelfItem('dotshirt', 'Рубашка деним в горошек', 7900, 'shirts', ['S', 'M', 'L', 'XL'], ['S', 'M', 'L', 'XL'], 'dostyk', 118, 'Хлопок 100%.', 'Джинсовая рубашка в мелкий горошек', 8),
    shelfItem('shorts', 'Шорты деним', 5900, 'trousers', ['XS', 'S', 'M', 'L'], ['XS', 'S', 'M', 'L'], 'mega-almaty', 92, 'Хлопок 100%.', 'Светлые джинсовые шорты', 9),
    shelfItem('tote', 'Сумка-шопер', 4900, 'bags', ['ONE SIZE'], ['ONE SIZE'], 'dostyk', 101, 'Плотный крафт, ручки — хлопок.', 'Шопер из крафта на сером фоне', 10),
    shelfItem('tee', 'Футболка меланж', 3900, 'tees', ['S', 'M', 'L', 'XL'], ['M', 'L', 'XL'], 'citymall', 96, 'Хлопок 95%, эластан 5%.', 'Голубая футболка меланж на вешалке', 11)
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
        { img: img('story-store'), kicker: 'Шымкент', title: 'Новый бокс приёма', text: 'ТРЦ Mega Planet, пр. Тауке хана, 35. Ежедневно 10:00–22:00.', cta: { label: 'Все магазины', href: '#/stores' } }
      ]
    }
  ];

  var onboarding = [
    { img: img('sell'), num: '01', title: 'Сдай', text: 'Сфотографируй старую вещь — AI оценит её за пару секунд. Отнеси в бокс у кассы.' },
    { img: img('onb-2'), num: '02', title: 'Получи баллы', text: 'Баллы тратятся на Полке −40%: 1 балл = 1,5 ₸, до 40% цены вещи.' },
    { img: img('onb-3'), num: '03', title: 'Выбирай дропы', text: 'Голосуй, какие модели привезти, и бронируй с депозитом 20%.' }
  ];

  var exchange = {
    store: 'ТРЦ Mega Alma-Ata',
    illiquid: 18,
    items: [
      {
        id: 'ex-sweatshirt', name: 'Свитшот белый', qty: 21, days: 140, price: 8900, img: img('ex-sweatshirt'),
        offers: [
          { type: 'transfer', city: 'Астана', partner: 'ТРЦ Keruen', chance: 84, note: 'Свитшоты там уходят за 16 дней', best: true },
          { type: 'swap', city: 'Шымкент', partner: 'ТРЦ Mega Planet', chance: 66, note: 'Обмен на 18 пар прямых джинсов' },
          { type: 'buy', city: 'Караганда', partner: 'ТРЦ City Mall', chance: 58, note: 'Выкуп партии по цене закупки' }
        ]
      },
      {
        id: 'ex-turtleneck', name: 'Водолазка голубая', qty: 14, days: 112, price: 6900, img: img('ex-turtleneck'),
        offers: [
          { type: 'transfer', city: 'Караганда', partner: 'ТРЦ City Mall', chance: 71, note: 'Высокий спрос на базовый трикотаж' },
          { type: 'swap', city: 'Астана', partner: 'ТРЦ Mega Silk Way', chance: 79, note: 'Обмен на 12 футболок оверсайз', best: true },
          { type: 'buy', city: 'Шымкент', partner: 'ТРЦ Mega Planet', chance: 52, note: 'Выкуп со скидкой 10%' }
        ]
      },
      {
        id: 'ex-blouse', name: 'Блузка с бантом', qty: 9, days: 131, price: 9900, img: img('ex-blouse'),
        offers: [
          { type: 'transfer', city: 'Астана', partner: 'ТРЦ Keruen', chance: 63, note: 'Офисный стиль в топе продаж' },
          { type: 'swap', city: 'Алматы', partner: 'ТРЦ Dostyk Plaza', chance: 58, note: 'Обмен на 7 юбок миди' },
          { type: 'buy', city: 'Шымкент', partner: 'ТРЦ Mega Planet', chance: 74, note: 'Готовы выкупить всю партию', best: true }
        ]
      },
      {
        id: 'ex-tote', name: 'Сумка-тоут чёрная', qty: 7, days: 96, price: 14900, img: img('ex-tote'),
        offers: [
          { type: 'transfer', city: 'Шымкент', partner: 'ТРЦ Mega Planet', chance: 69, note: 'Новый магазин — пустая полка аксессуаров', best: true },
          { type: 'swap', city: 'Караганда', partner: 'ТРЦ City Mall', chance: 55, note: 'Обмен на 9 рюкзаков' },
          { type: 'buy', city: 'Астана', partner: 'ТРЦ Keruen', chance: 47, note: 'Выкуп со скидкой 15%' }
        ]
      },
      {
        id: 'ex-bag', name: 'Сумка кроко', qty: 5, days: 103, price: 17900, img: img('ex-bag'),
        offers: [
          { type: 'transfer', city: 'Астана', partner: 'ТРЦ Mega Silk Way', chance: 77, note: 'Модель в вишлистах 120 покупателей', best: true },
          { type: 'swap', city: 'Алматы', partner: 'ТРЦ Dostyk Plaza', chance: 61, note: 'Обмен на 5 шоперов' },
          { type: 'buy', city: 'Караганда', partner: 'ТРЦ City Mall', chance: 49, note: 'Выкуп по цене закупки' }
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
      city: 'Алматы',
      points: 1800,
      history: [
        { id: 'h1', type: 'credit', amount: 600, title: 'Футболка · Отличное', note: 'ТРЦ Mega Alma-Ata', at: now - 1 * DAY },
        { id: 'h2', type: 'credit', amount: 1300, title: 'Джинсы · Хорошее', note: 'ТРЦ Mega Alma-Ata', at: now - 3 * DAY },
        { id: 'h3', type: 'debit', amount: 950, title: 'Полка −40%: Сумка-шопер', note: 'ТРЦ Dostyk Plaza', at: now - 10 * DAY },
        { id: 'h4', type: 'credit', amount: 850, title: 'Свитер · Хорошее', note: 'ТРЦ Dostyk Plaza', at: now - 14 * DAY }
      ],
      weekly: { key: null, count: 2 },
      items: [
        { id: 'i1', cat: 'tees', category: 'Футболка', brand: 'Uniqlo', condition: 'Отличное', points: 600, photo: img('cat-tees').s, status: 'credited', store: 'mega-almaty', code: '318274', at: now - 1 * DAY },
        { id: 'i2', cat: 'jeans', category: 'Джинсы', brand: 'Levi’s', condition: 'Хорошее', points: 1300, photo: img('cat-jeans').s, status: 'credited', store: 'mega-almaty', code: '904152', at: now - 3 * DAY },
        { id: 'i3', cat: 'knit', category: 'Свитер', brand: 'Massimo Dutti', condition: 'Хорошее', points: 850, photo: img('cat-knit').s, status: 'credited', store: 'dostyk', code: '552781', at: now - 14 * DAY }
      ],
      drops: drops.reduce(function (acc, d) { acc[d.id] = { count: d.count, votes: d.votes, voted: false }; return acc; }, {}),
      dropsDeadline: now + dropWindowMs,
      dropsDemo: false,
      bookings: [
        { id: 'b0', dropId: null, name: 'Кардиган оверсайз', img: img('arch-knit').s, size: 'M', price: 12900, deposit: 2580, rest: 10320, status: 'ready', code: 'SSK7M2Q', store: 'mega-almaty', at: now - 20 * DAY }
      ],
      reserved: [],
      storiesSeen: {},
      notifications: [
        { id: 'n1', title: 'Порог набран', text: 'Худи оверсайз: 20 / 20 броней — партия заказана.', at: now - 2 * 3600e3, read: false, href: '#/drops' },
        { id: 'n2', title: 'Баллы начислены', text: '+600 баллов за футболку. Баланс — 1 800 баллов.', at: now - 1 * DAY, read: false, href: '#/history' },
        { id: 'n3', title: 'Новый бокс в Шымкенте', text: 'ТРЦ Mega Planet принимает вещи с сегодняшнего дня.', at: now - 3 * DAY, read: true, href: '#/stores' }
      ],
      notif: { drops: true, threshold: true, points: true, shelf: false },
      exchange: {}
    };
  }

  return {
    config: config, rules: rules, categories: categories, notAccepted: notAccepted, stores: stores, cities: cities,
    drops: drops, dropWindowMs: dropWindowMs, archive: archive, shelf: shelf, shelfCategories: shelfCategories,
    priceRanges: priceRanges, sorts: sorts, stories: stories, onboarding: onboarding, exchange: exchange, faq: faq,
    seed: seed, img: img
  };
})();
