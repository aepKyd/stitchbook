# Список ниток для покупки и размер вышивки — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Экран «Купить нитки» с оценкой мотков и галочками «куплено», выгрузка текстом, CSV и PDF, размер вышивки в см на рабочем экране и в карточке схемы.

**Architecture:** Чистый модуль `shopping.js` (UMD) считает размер, мотки, строки списка, текст и CSV. `stitchfile.js` и `unpack()` нормализуют новые поля схемы `buy`/`strands` через него. `index.html` хранит `S.buy`/`S.strands`, показывает размер, рисует экран «Купить» и печатает список через `window.print()`.

**Tech Stack:** ванильный JS, `node --test`, Playwright для браузерной проверки.

**Spec:** `openspec/changes/thread-shopping/design.md`, `openspec/changes/thread-shopping/specs/thread-shopping/spec.md`, `openspec/changes/thread-shopping/specs/chart-size/spec.md`

## Global Constraints

- Без сборки и зависимостей. `shopping.js` — UMD (`root.Shopping`, `module.exports`), подключается `<script src="shopping.js"></script>` **до** `stitchfile.js`; в `ASSETS` `sw.js`; `VERSION = "stitchbook-v5"`.
- Размер: `w·2.54/count × h·2.54/count`, один знак, десятичная запятая; строка `сетка 100×143 · 18,1×25,9 см · Aida 14`.
- Мотки: `s = 2.54/count`; расход одного сложения: крестик `6.4·s`, прямой стежок бэкстича `2.7·s`, диагональный `3.8·s`; × сложения (`strands.x` для крестиков, `strands.bs` для бэкстича); × `1.2`; моток = `4800` см; `max(1, ceil(...))`.
- Сложения: целые 1–3, умолчание `{x: 2, bs: 1}`.
- Формат файла остаётся `v: 2`; новые необязательные поля `buy: string[]` (коды DMC), `strands: {x, bs}`.
- Сортировка строк: коды из одних цифр — по числу; остальные — после, по алфавиту без учёта регистра.
- Склонение: 1 моток, 2–4 мотка, 5–20 мотков, 21 моток, 22 мотка, 11–14 мотков.
- CSV: BOM `﻿`, разделитель `;`, CRLF, колонки `Код;Название;Крестики;Стежки бэкстича;Мотки;Куплено`, «Куплено» = `да` или пусто; имя файла `<название с _ вместо пробелов>.нитки.csv`.
- Галочки и сложения не попадают в `S.undo`, сохраняются через `queueSave()`.
- Вёрстка — в существующем стиле приложения (переменные `--card`, `--rule`, `--mono`, `--display`, классы `.btn`, `.sw`); область касания строки ≥ 44 px.
- Тесты: `node --test tests/*.test.js`. После правок закэшированных файлов — `VERSION` в `sw.js` (уже `v5` в Task 2).

## Review Focus

1. Схема без бэкстича и старая сохранённая схема без `buy`/`strands`/`count` в списке: открывается, список покупки строится, переключатель бэкстича скрыт, карточка без см не ломается. Тесты: Task 1 `normStrands/normBuy без полей`, Task 2 браузерная проверка (a), (d).
2. Переход между двумя схемами: отметки первой не появляются во второй. Task 2 браузерная проверка (c).
3. Один код у двух индексов (крестики + бэкстич; один выключен): одна строка, расход только включённых. Task 1 тест `общий код и skip`.
4. Имя нитки или схемы с `;`, `"`, `<`: CSV не разъезжается, экран не ломается (innerHTML только через `esc`). Task 1 тест `toCSV экранирует`, Task 3 проверка (e).
5. `navigator.share` есть, но пользователь закрыл меню (`AbortError`) — без тоста об ошибке и без копирования. Task 4 проверка (b).

---

### Task 1: Модуль `shopping.js`

**Files:**
- Create: `shopping.js`
- Test: `tests/shopping.test.js`

**Interfaces:**
- Produces (`Shopping.*`):
  - `sizeCm(w, h, count) → {w: number, h: number}`
  - `fmtCm(v: number) → string` — `"18,1"`
  - `sizeLine(w, h, count) → string` — `"сетка 100×143 · 18,1×25,9 см · Aida 14"`
  - `skeins(crosses, bsStraight, bsDiag, count, strands) → int`
  - `plural(n) → "моток"|"мотка"|"мотков"`
  - `normStrands(v) → {x, bs}` — каждое целое 1–3, иначе умолчание (2 / 1)
  - `normBuy(v, colors) → string[]` — `v` не массив → `[]`; строки, `slice(0,16)`, только коды из `colors`, без повторов
  - `buildList({w, colors, grid, lines, count, strands, bought: Set<string>}) → {rows, total}`; `lines` — формат памяти `[{c, segs: [[n1, n2], …]}]`; строка `{code, name, r, g, b, crosses, bsStraight, bsDiag, onlyBs, skeins, bought}`; `total = {colors, skeins, bought}`
  - `toText(meta, list) → string`, где `meta = {name, w, h, count, strands, hasLines}`
  - `toCSV(list) → string`

- [ ] **Step 1: Написать тесты** в `tests/shopping.test.js` (стиль как в `tests/stitchfile.test.js`):
  - `sizeLine(100, 143, 14) === "сетка 100×143 · 18,1×25,9 см · Aida 14"`; `fmtCm(18.14) === "18,1"`.
  - `skeins(1700,0,0,14,{x:2,bs:1}) === 1`; `skeins(1800,0,0,14,{x:2,bs:1}) === 2`; `skeins(0,3,0,14,{x:2,bs:1}) === 1`; `skeins(5000,0,0,14,{x:3,bs:1}) > skeins(5000,0,0,14,{x:2,bs:1})`; `skeins(5000,0,0,18,…) < skeins(5000,0,0,11,…)`.
  - Диагональ дороже прямого: при `bs:3` и большом числе стежков `skeins(0,0,20000,14,{x:2,bs:3}) > skeins(0,20000,0,14,{x:2,bs:3})`.
  - `plural`: 1 моток, 2 мотка, 5 мотков, 11 мотков, 21 моток, 22 мотка.
  - `normStrands(undefined)` → `{x:2,bs:1}`; `normStrands({x:4,bs:0})` → `{x:2,bs:1}`; `normStrands({x:3,bs:2})` → `{x:3,bs:2}`.
  - `normBuy("310", colors)` → `[]`; `normBuy(["310","310","999"], colors с 310)` → `["310"]`.
  - `buildList`, общий код и skip: `colors = [{code:"310",…}, {code:"White",…}, {code:"310",bs:true}, {code:"3865",skip:true}]`, `grid` с крестиками 0, 1 и 3, линия нитки 2 из прямого и диагонального стежка (w=3) → строки `310` (крестики + `bsStraight:1, bsDiag:1`, `onlyBs:false`), `White`; нет `3865`. Если выключить индекс 0 — строка `310` с `crosses:0`, `onlyBs:true`.
  - Нитка без расхода не попадает в строки.
  - Крестики считаются по `grid`, а не по `colors[i].count` (дать заведомо неверный `count`).
  - Сортировка: коды `["3865","White","150","B5200","ecru"]` → `150, 3865, B5200, ecru, White`.
  - `bought`: `Set(["310","999"])` → у строки `310` `bought:true`, `total.bought === 1`.
  - `toCSV`: начинается с `﻿`, строки через `\r\n`, заголовок как в Global Constraints, имя `a;b"c` → `"a;b""c"`, купленная → `да`.
  - `toText`: первая строка `Нитки DMC — <name>`, вторая — `sizeLine`, строки `☐ DMC 3865 Winter White — 1 моток`, `☑ …` для купленных, ` (бэкстич)` для `onlyBs`; строка про сложения `крестики в 2 сложения, бэкстич в 1` (без «, бэкстич …», если `hasLines` false); последняя `Итого: N цвет(а/ов), M моток/мотка/мотков`.

- [ ] **Step 2: Запустить** `node --test tests/shopping.test.js` — FAIL (`Cannot find module '../shopping.js'`).

- [ ] **Step 3: Реализовать `shopping.js`** по интерфейсам выше. Константы `CROSS = 6.4, BS_STRAIGHT = 2.7, BS_DIAG = 3.8, RESERVE = 1.2, SKEIN_CM = 4800` в начале модуля. Узел стежка: `x = n % (w+1)`, `y = floor(n / (w+1))`; диагональ — отличаются и x, и y. Склонение слова «цвет» для итога — та же схема (`цвет/цвета/цветов`), отдельная функция или параметр `plural(n, forms)`.

- [ ] **Step 4: Запустить** `node --test tests/*.test.js` — все PASS.

- [ ] **Step 5: Коммит** `git add shopping.js tests/shopping.test.js && git commit -m "shopping.js: размер, мотки, список покупки, текст и CSV (#9)"`

---

### Task 2: Поля схемы, размер на рабочем экране и в карточке

**Files:**
- Modify: `stitchfile.js` (возврат `parseStitchFile`, ~строка 83)
- Modify: `sw.js` (`VERSION`, `ASSETS`)
- Modify: `index.html`: `<script>` (~строка 279), `S` (~452), `build()` (~666), `pack()`/`saveProject()`/`unpack()`/`refreshProjects()` (~1042–1090), шапка панели «Нитки» (~264), `renderThreads()` (~980)
- Test: `tests/stitchfile.test.js`

**Interfaces:**
- Consumes: `Shopping.normBuy`, `Shopping.normStrands`, `Shopping.sizeLine`, `Shopping.sizeCm`, `Shopping.fmtCm` (Task 1).
- Produces: `S.buy: Set<string>`, `S.strands: {x, bs}`; элемент `#sizeLine` в шапке панели «Нитки»; запись списка схем `{id, name, w, h, count, at}`.

- [ ] **Step 1: Тесты в `tests/stitchfile.test.js`** (вверху `require("../shopping.js")` до `stitchfile.js`, чтобы `globalThis.Shopping` был задан, если `stitchfile.js` берёт его оттуда; или `stitchfile.js` сам делает `require("./shopping.js")` под Node — выбрать одно):
  - v2 с `buy: ["310"]`, `strands: {x:3, bs:2}` → те же значения в результате.
  - `buy: ["310","999"]` → `["310"]`; `buy: "310"` → `[]` без ошибки; `strands: {x:"2"}` → `{x:2,bs:1}`.
  - v2 и v1 без полей → `buy: []`, `strands: {x:2,bs:1}`.

- [ ] **Step 2: Запустить** `node --test tests/stitchfile.test.js` — новые FAIL.

- [ ] **Step 3: `stitchfile.js`** возвращает `buy: Shopping.normBuy(p.buy, colors)`, `strands: Shopping.normStrands(p.strands)`. Под Node — `require("./shopping.js")`, в браузере — `root.Shopping`.

- [ ] **Step 4: `node --test tests/*.test.js`** — все PASS.

- [ ] **Step 5: `index.html` и `sw.js`:**
  - `<script src="shopping.js"></script>` перед `stitchfile.js`; `sw.js`: `"shopping.js"` в `ASSETS`, `VERSION = "stitchbook-v5"`.
  - `S`: `buy: new Set(), strands: {x:2, bs:1}`. `build()`: те же значения в `Object.assign`.
  - `pack()`: `buy: [...S.buy], strands: S.strands`.
  - `unpack()`: **всегда** `S.buy = new Set(Shopping.normBuy(p.buy, p.colors))`, `S.strands = Shopping.normStrands(p.strands)`.
  - `saveProject()`: в `meta` добавить `count: S.count`.
  - Открытие из списка (`data-open`, ~строка 1083): если у записи нет `count` — дописать `count` из загруженной схемы в `stitch:index`, `at` не менять.
  - `refreshProjects()`: `<small>` = `${p.w}×${p.h} · ${Ш}×${В} см · дата`, если `p.count`; иначе как сейчас.
  - Шапка панели «Нитки»: под `<h2>` строка `<div class="sizeLine" id="sizeLine"></div>` (моно, 11.5px, `--muted`, padding как у `h2`); заполняется в `renderThreads()` через `Shopping.sizeLine(S.w, S.h, S.count)`.

- [ ] **Step 6: Браузерная проверка (Playwright)** на свежем порту `python3 -m http.server <порт>` из worktree (новый порт — без старого service worker). Построить схему из сгенерированной картинки (как в прошлых планах). Ожидания:
  - (a) В панели «Нитки» строка `сетка W×H · … см · Aida 14` совпадает с формой настроек.
  - (b) «✕» → на главной карточка с `· … см ·`.
  - (c) Двум схемам выставить разный `S.buy` через `evaluate` + `saveProject()`; открыть первую, вторую, снова первую — у каждой свой `S.buy`.
  - (d) Положить в `localStorage` запись списка без `count` и схему без `buy`/`strands`: карточка без см и без ошибок в консоли; после «Открыть» и возврата карточка показывает см, дата та же.
  - (e) «Файл схемы» → импорт этого файла: `S.buy` и `S.strands` те же.

- [ ] **Step 7: Коммит** `git commit -am "Поля покупки в схеме, размер вышивки на рабочем экране и в карточке (#9)"` (плюс `git add` новых файлов, если есть).

---

### Task 3: Экран «Купить» и PDF через печать

**Files:**
- Modify: `index.html`: разметка после `#threads` (~строка 276), стили (рядом с `.threads`, плюс `@media print`), кнопка «Купить» в `.foot` панели (~строка 270), новый блок JS после «панели ниток» (~строка 1035)

**Interfaces:**
- Consumes: `Shopping.buildList`, `Shopping.sizeLine`, `Shopping.plural`, `S.buy`, `S.strands`, `queueSave()`, `esc()`, `hex()`.
- Produces: `openBuy()`, `closeBuy()`, `renderBuy()`; `#buy` (слой), `#buyList`, `#buyTotal`, `#buyPdf`, `#buyShare`, `#buyCsv`; `#printList` (блок печати).

- [ ] **Step 1: Разметка и стили.** Слой `#buy` (`position:fixed; inset:0`, `z-index` выше шторки и её подложки, фон `--card`, колонка: шапка — список с прокруткой — подвал). Шапка: «Купить нитки», «✕» (`#closeBuy`), строка `S.name · sizeLine`, переключатели сложений: «Крестики: [1][2][3] сложения», «Бэкстич: [1][2][3]» (блок бэкстича скрыт при `S.lines.length === 0`; выбранная кнопка — `aria-pressed="true"`). Строка: квадрат-галочка, `.sw` цвета, `DMC <код>` моно, название, «N мотк…», пометка «бэкстич» у `onlyBs`; купленная — `opacity:.45`, галочка отмечена. Подвал: итог `N цвет… · M мотк… · куплено K из N` и кнопки `Поделиться`, `CSV`, `PDF` (`Поделиться` и `CSV` пока без обработчиков — Task 4).

- [ ] **Step 2: Поведение.** «Купить» в панели → `openBuy()`; `#closeBuy` → `closeBuy()`; шторку не трогать. Касание строки — переключить код в `S.buy`, `renderBuy()`, `queueSave()`. Кнопка сложений — `S.strands.x|bs = n`, `renderBuy()`, `queueSave()`. Все имена и коды — через `esc()`.

- [ ] **Step 3: PDF.** `#buyPdf`: собрать `#printList` заново (заголовок: `Нитки DMC — <name>`, `sizeLine`, сложения; таблица: пустой квадрат, `.sw` цвета, код, название, мотки; итог), затем `window.print()`. `@media print`: скрыть всё, кроме `#printList`; `#printList` вне печати скрыт; `.sw` с `print-color-adjust: exact; -webkit-print-color-adjust: exact`.

- [ ] **Step 4: Браузерная проверка (Playwright)**, свежий порт. Ожидания:
  - (a) «Нитки» → «Купить»: число строк = число различных кодов включённых ниток с расходом; итог совпадает с суммой мотков строк.
  - (b) Порядок строк — по Global Constraints.
  - (c) Тап по строке → приглушена, «куплено 1 из N»; перезагрузка страницы, открыть схему → отметка на месте.
  - (d) Сложения крестиков 2 → 3: сумма мотков не уменьшилась, после перезагрузки выбрано 3. Схема с ползунком «Контуры: нет» — блока бэкстича нет.
  - (e) Через `evaluate` дать нитке имя `<b>x</b>;"` и `renderBuy()` — текст виден буквально, разметка не сломана.
  - (f) `page.emulateMedia({media:"print"})` + скриншот после сборки `#printList` (вызвать сборку без `print()`): на странице только список, видны образцы цветов, пустые квадраты.
  - (g) «✕»: шторка в том же состоянии, схема на том же месте (`S.view` не изменился).

- [ ] **Step 5: `node --test tests/*.test.js`** — PASS. **Коммит** `git commit -am "Экран «Купить нитки» и печать списка (#9)"`.

- [ ] **Step 6: Точка остановки — проверка человеком на iPhone.** Сообщить человеку, как открыть ветку на телефоне, и попросить: открыть приложение с домашнего экрана, «Нитки» → «Купить» → «PDF». Результат записать в ledger. Если печать открылась — Task 5 пропускается (отметить в ledger и design.md). Если нет — Task 5 выполняется.

---

### Task 4: «Поделиться» и CSV

**Files:**
- Modify: `index.html` (обработчики `#buyShare`, `#buyCsv`)
- Modify: `README.md` (раздел о возможностях: список покупки; убрать из «Чего ещё нет» пункт про печатный PDF, если он теперь закрыт — оставить, если речь о печати самой схемы)

**Interfaces:**
- Consumes: `Shopping.toText`, `Shopping.toCSV`, `Shopping.buildList`, `toast()`.

- [ ] **Step 1: `#buyShare`.** `text = Shopping.toText({name:S.name, w:S.w, h:S.h, count:S.count, strands:S.strands, hasLines:S.lines.length>0}, list)`. Если есть `navigator.share` — `await navigator.share({title:"Нитки DMC — "+S.name, text})`; `AbortError` — молча; иная ошибка — как при отсутствии `share`. Без `share` — `navigator.clipboard.writeText(text)` → тост «Список скопирован»; если и он упал — тост «Не удалось скопировать список».

- [ ] **Step 2: `#buyCsv`.** `Blob([Shopping.toCSV(list)], {type:"text/csv;charset=utf-8"})`, скачивание так же, как `#export` (~строка 1094), имя по Global Constraints, тост «Список скачан».

- [ ] **Step 3: Браузерная проверка (Playwright).**
  - (a) Без `navigator.share` (`delete navigator.share` в `addInitScript`), с разрешением буфера: после «Поделиться» `navigator.clipboard.readText()` равен ожидаемому тексту (первая строка, строка размера, строки ниток), тост «Список скопирован».
  - (b) Подменить `navigator.share = () => Promise.reject(new DOMException("x","AbortError"))`: нет тоста и буфер не изменился.
  - (c) «CSV» → `page.waitForEvent("download")`: имя `…​.нитки.csv`, содержимое начинается с BOM, заголовок как в Global Constraints, число строк = строк на экране + 1.

- [ ] **Step 4: `node --test tests/*.test.js`** — PASS. **Коммит** `git commit -am "Список ниток: поделиться текстом и CSV (#9)"`.

---

### Task 5 (условная): PDF через файл, если печать на iPhone не работает

Выполняется, только если в Task 3 Step 6 человек сообщил, что печать не открывается.

**Files:**
- Modify: `index.html` (обработчик `#buyPdf`)

- [ ] **Step 1:** Определить режим «на домашнем экране» (`matchMedia("(display-mode: standalone)").matches || navigator.standalone`) и iOS (`/iP(hone|ad|od)/` или `MacIntel` с `maxTouchPoints > 1`). В этом режиме `#buyPdf` собирает самостоятельный HTML (тот же контент, что `#printList`, со встроенными стилями печати) и отдаёт `navigator.share({files:[new File([html], "<имя>.нитки.html", {type:"text/html"})]})`; при `!navigator.canShare?.({files})` — тост «Печать недоступна — используйте „Поделиться“ или CSV». В остальных случаях — `window.print()`, как в Task 3.
- [ ] **Step 2:** Playwright: эмулировать `navigator.standalone = true` и iPhone UA, подменить `navigator.share`/`canShare` и проверить, что передан один файл `.html`, содержащий все коды из списка.
- [ ] **Step 3:** Человек проверяет на iPhone: файл открывается, из него печатается/сохраняется PDF.
- [ ] **Step 4:** Коммит `git commit -am "PDF списка на iPhone: файл через «Поделиться» (#9)"`; дописать решение в `design.md` раздел `## Decisions made without discussion`.
