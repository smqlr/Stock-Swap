# StockSwap

Сайт и мобильное веб-приложение (PWA) для сети магазинов в **Актобе**. Покупатель сдаёт старую одежду за баллы, тратит их на Полке −40% и голосует за модели будущих дропов. Магазины города обмениваются неликвидом на бирже.

Всё на HTML, CSS и чистом JavaScript: без фреймворков, без сборки и без внешних CDN. Шрифты и фото лежат в репозитории.

| Что | Где | Адрес |
| --- | --- | --- |
| Одностраничный сайт | `index.html` | `/` |
| Приложение (PWA) | `app/` | `/app/` |
| Презентация (питч-дек) | `pitch/` | `/pitch/` |
| Текст питча и план проекта | `docs/` | — |
| Шрифты и фото | `assets/` | — |

## Запуск

Нужен любой статический сервер: service worker, установка PWA и камера не работают с `file://`.

```bash
python3 -m http.server 8000
```

Затем откройте http://localhost:8000/ (сайт) и http://localhost:8000/app/ (приложение).

Камера в сканере работает только по HTTPS или на `localhost`. Для проверки на телефоне выложите папку на любой статический хостинг с HTTPS: GitHub Pages, Netlify, Vercel, Cloudflare Pages. Без камеры сканер предлагает выбрать фото из галереи или демо-фото.

## Питч

Презентация — 13 слайдов 16:9 в одном файле `pitch/index.html`, без внешних зависимостей: шрифты и фото берутся из `assets/`, скриншоты сайта и приложения лежат в `pitch/img/`. Откройте http://localhost:8000/pitch/ или просто сам файл в браузере.

| Клавиша | Действие |
| --- | --- |
| → / пробел / клик | следующий слайд |
| ← | предыдущий слайд |
| `N` | текст спикера под слайдом |
| `F` | полный экран |
| `Home` / `End` | первый / последний слайд |

Та же презентация в PowerPoint — `pitch/StockSwap-pitch.pptx`: слайды редактируемые, текст спикера в заметках, QR-коды кликабельны. Шрифт — Arial, чтобы файл одинаково открывался на любом компьютере.

Номер слайда хранится в адресе (`/pitch/#7`), `?notes` сразу включает текст спикера. Печать в PDF (Ctrl+P) выводит по слайду на страницу. Полный текст выступления с номерами слайдов — `docs/StockSwap-pitch.md`, около 5,5–6 минут вместе с живым показом при регламенте 5–7. Текст идёт по разделу кейса «Ожидаемые результаты»: анализ и причины, концепция, бизнес-модель, финансы, план, риски, демонстрация, итог.

На слайде 12 два QR-кода для зала: приложение — https://smqlr.github.io/Stock-Swap/app/, сайт — https://smqlr.github.io/Stock-Swap/. Они ведут на GitHub Pages ветки по умолчанию; если адрес хостинга поменяется, QR нужно пересобрать.

## Магазины

Региональная версия: только Актобе. Боксы приёма — у касс трёх торговых центров:

| Торговый центр | Адрес |
| --- | --- |
| ТРЦ Keruen City | ул. Маметовой, 4 |
| ТЦ CITY Shopping Center | 12-й мкр., 21Л |
| ТРК Aqtobe Mall | пр. Санкибай батыра, 14Д |

Список задаётся в двух местах: `STORES` в `index.html` и `stores` в `app/data.js`. Этаж и место бокса («1 этаж, у кассы»), часы работы 10:00–22:00 и расстояния в приложении — демо-значения, их нужно заменить реальными. Кнопка «Маршрут» открывает поиск по названию и адресу в 2ГИС Актобе. В режиме «Карта» показывается карта города без меток.

## Настройка

**Сайт.** Объект `CONFIG` в начале скрипта в `index.html`:

```js
var CONFIG = {
  social: { instagram: '…', tiktok: '…' }
};
```

**Приложение.** Объект `config` в `app/data.js`: телефон поддержки. Там же правила программы: курс 1 балл = 1,5 ₸, до 40% цены баллами, 5 вещей в неделю, депозит 20%, цифры неликвида.

**Оценка вещей (AI).** Функция `analyzeItem(photo, options)` лежит в `app/ai.js`. Сейчас это заглушка: через ~1,2 с она возвращает правдоподобный результат. Чтобы подключить vision-модель, замените тело функции запросом к своему бэкенду и верните объект того же формата. Формат и пример описаны в комментарии в начале файла.

## Демо-режим

Бэкенда нет: данные хранятся в `localStorage` браузера.

| Ключ | Что хранит |
| --- | --- |
| `stockswap.user` | вход по телефону; общий для сайта и приложения |
| `stockswap.app.v2` | баллы, сданные вещи, брони, уведомления в приложении |
| `stockswap.site.v1` | брони дропов на сайте |

- **SMS.** Код не отправляется на телефон: он показывается в баннере, который имитирует SMS. Кнопка «Вставить» подставляет код.
- **Сданная вещь.** Через ~6 с вещь «принимается», через ~10 с приходят баллы. Так можно пройти путь целиком за минуту.
- **Дропы.** На экране «Дропы» есть переключатель «Показать, как будет»: он открывает голосование до достижения цели по неликвиду.
- **Сброс.** Профиль → Настройки → «Сбросить демо-данные».

## Дизайн-система

- **Цвета.** #FFFFFF, #000000 и #767676. Акцент #FF5A1F используется только для «Дроп», «×1,5», LIVE и полос прогресса.
- **Шрифты.** Oswald 500 для заголовков капсом, Inter для текста.
- **Без украшений.** Нет градиентов, теней и скруглений.
- **Сетка.** Кратна 8 px. Области нажатия от 44 px. Контраст по WCAG AA.
- **Отзывчивость.** Сайт проверен на ширине от 360 до 1920 px. Приложение рассчитано на 390×844; на десктопе оно открывается колонкой по центру.
- **Доступность.** `prefers-reduced-motion` учитывается, оверлеи и шторки держат фокус внутри и закрываются по Esc.

## Проверка

Перед сдачей всё прогнано через Playwright (Chromium).

- **Сайт.** 10 ширин от 360 до 1920 px:
  - нет горизонтальной прокрутки и битых картинок, в консоли ни одной ошибки;
  - проверены меню, поиск, вход по SMS, бронь, заявка магазина, установка, FAQ и подписка.
- **Приложение.**
  - **Путь пользователя:** онбординг → вход → сканер (камера, галерея, демо) → сдача вещи → начисление баллов → бронь дропа → покупка на Полке с баллами → отмена брони → профиль.
  - **Навигация:** диплинки и кнопка «Назад».
  - **Офлайн:** service worker кэширует 74 файла.

## Фото

Все фото с [Unsplash](https://unsplash.com) по [лицензии Unsplash](https://unsplash.com/license): можно использовать бесплатно, в том числе в коммерческих проектах.

Фото обрезаны, сжаты в WebP двух размеров (`-s` 480 px, `-l` 1080/1440 px), с части убраны логотипы сторонних брендов. Это плейсхолдеры: перед запуском замените их собственной съёмкой.

<details>
<summary>Источники</summary>

| Файл | Оригинал |
| --- | --- |
| `arch-coat` | https://images.unsplash.com/photo-1632149877166-f75d49000351 |
| `arch-jeans` | https://images.unsplash.com/photo-1576995853123-5a10305d93c0 |
| `arch-knit` | https://images.unsplash.com/photo-1509319117193-57bab727e09d |
| `banner` | https://images.unsplash.com/photo-1624206112918-f140f087f9b5 |
| `biz` | https://images.unsplash.com/photo-1485518882345-15568b007407 |
| `cat-bags` | https://images.unsplash.com/photo-1604176424472-17cd740f74e9 |
| `cat-jeans` | https://images.unsplash.com/photo-1602293589930-45aad59ba3ab |
| `cat-knit` | https://images.unsplash.com/photo-1631541909061-71e349d1f203 |
| `cat-outer` | https://images.unsplash.com/photo-1559582798-678dfc71ccd8 |
| `cat-shoes` | https://images.unsplash.com/photo-1491553895911-0055eca6402d |
| `cat-tees` | https://images.unsplash.com/photo-1627225924765-552d49cf47ad |
| `drop-hoodie` | https://images.unsplash.com/photo-1556821840-3a63f95609a7 |
| `drop-shirt` | https://images.unsplash.com/photo-1558171813-4c088753af8f |
| `drop-skirt` | https://images.unsplash.com/photo-1577900232427-18219b9166a0 |
| `drop-trench` | https://images.unsplash.com/photo-1539533018447-63fcce2678e3 |
| `edit-people` | https://images.unsplash.com/photo-1598554747436-c9293d6a588f |
| `edit-rack` | https://images.unsplash.com/photo-1551232864-3f0890e580d9 |
| `ex-bag` | https://images.unsplash.com/photo-1594633313593-bab3825d0caf |
| `ex-blouse` | https://images.unsplash.com/photo-1583846717393-dc2412c95ed7 |
| `ex-sweatshirt` | https://images.unsplash.com/photo-1620799140408-edc6dcb6d633 |
| `ex-tote` | https://images.unsplash.com/photo-1614179689702-355944cd0918 |
| `ex-turtleneck` | https://images.unsplash.com/photo-1504703395950-b89145a5425b |
| `hero-a` | https://images.unsplash.com/photo-1571513722275-4b41940f54b8 |
| `hero-b` | https://images.unsplash.com/photo-1619603364904-c0498317e145 |
| `onb-2` | https://images.unsplash.com/photo-1558769132-cb1aea458c5e |
| `onb-3` | https://images.unsplash.com/photo-1601762603339-fd61e28b698a |
| `sell` | https://images.unsplash.com/photo-1516762689617-e1cffcef479d |
| `shelf-backpack` | https://images.unsplash.com/photo-1622560480605-d83c853bc5c3 |
| `shelf-bomber` | https://images.unsplash.com/photo-1591047139829-d91aecb6caea |
| `shelf-denimdress` | https://images.unsplash.com/photo-1591369822096-ffd140ec948f |
| `shelf-dotshirt` | https://images.unsplash.com/photo-1596755094514-f87e34085b2c |
| `shelf-joggers` | https://images.unsplash.com/photo-1594633312681-425c7b97ccd1 |
| `shelf-jumpsuit` | https://images.unsplash.com/photo-1618932260643-eee4a2f652a6 |
| `shelf-leather` | https://images.unsplash.com/photo-1551028719-00167b16eac5 |
| `shelf-poncho` | https://images.unsplash.com/photo-1434389677669-e08b4cac3105 |
| `shelf-shorts` | https://images.unsplash.com/photo-1591195853828-11db59a44f6b |
| `shelf-tee` | https://images.unsplash.com/photo-1564584217132-2271feaeb3c5 |
| `shelf-tote` | https://images.unsplash.com/photo-1544816155-12df9643f363 |
| `story-howto` | https://images.unsplash.com/photo-1604176354204-9268737828e4 |
| `story-shelf` | https://images.unsplash.com/photo-1490481651871-ab68de25d43d |
| `story-store` | https://images.unsplash.com/photo-1441986300917-64674bd600d8 |

</details>

Шрифты Oswald и Inter распространяются по лицензии SIL Open Font License 1.1.
