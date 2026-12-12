"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Sh = require("../shopping.js");

const X2 = { x: 2, bs: 1 };

test("размер: строка для 100×143 на Aida 14", () => {
  assert.equal(Sh.sizeLine(100, 143, 14), "сетка 100×143 · 18,1×25,9 см · Aida 14");
  assert.equal(Sh.fmtCm(18.14), "18,1");
  const s = Sh.sizeCm(14, 28, 14);
  assert.equal(s.w, 2.54);
  assert.equal(s.h, 5.08);
});

test("мотки: ориентир на Aida 14 в 2 сложения", () => {
  assert.equal(Sh.skeins(1700, 0, 0, 14, X2), 1);
  assert.equal(Sh.skeins(1800, 0, 0, 14, X2), 2);
});

test("мотки: пара стежков — один моток", () => {
  assert.equal(Sh.skeins(0, 3, 0, 14, X2), 1);
});

test("мотки: больше сложений — больше мотков", () => {
  assert.ok(Sh.skeins(5000, 0, 0, 14, { x: 3, bs: 1 }) > Sh.skeins(5000, 0, 0, 14, X2));
});

test("мотки: мелкая канва расходует меньше крупной", () => {
  assert.ok(Sh.skeins(5000, 0, 0, 18, X2) < Sh.skeins(5000, 0, 0, 11, X2));
});

test("мотки: диагональный стежок дороже прямого", () => {
  const S3 = { x: 2, bs: 3 };
  assert.ok(Sh.skeins(0, 0, 20000, 14, S3) > Sh.skeins(0, 20000, 0, 14, S3));
});

test("склонение: моток / мотка / мотков", () => {
  const got = [1, 2, 5, 11, 21, 22].map(n => Sh.plural(n));
  assert.deepEqual(got, ["моток", "мотка", "мотков", "мотков", "моток", "мотка"]);
});

test("сложения: умолчание и диапазон 1–3", () => {
  assert.deepEqual(Sh.normStrands(undefined), { x: 2, bs: 1 });
  assert.deepEqual(Sh.normStrands({ x: 4, bs: 0 }), { x: 2, bs: 1 });
  assert.deepEqual(Sh.normStrands({ x: "2" }), { x: 2, bs: 1 });
  assert.deepEqual(Sh.normStrands({ x: 3, bs: 2 }), { x: 3, bs: 2 });
});

test("отметки: только коды схемы, без повторов, не массив → пусто", () => {
  const colors = [{ code: "310" }, { code: "White" }];
  assert.deepEqual(Sh.normBuy("310", colors), []);
  assert.deepEqual(Sh.normBuy(undefined, colors), []);
  assert.deepEqual(Sh.normBuy(["310", "310", "999", 5], colors), ["310"]);
});

// w=3, h=2: узлы (w+1)×(h+1) = 4×3, n = y*4 + x
function scheme(over = {}) {
  const colors = [
    { code: "310", name: "Black", r: 0, g: 0, b: 0, count: 999 },
    { code: "White", name: "White", r: 252, g: 251, b: 248, count: 0 },
    { code: "310", name: "Black", r: 0, g: 0, b: 0, bs: true, count: 0 },
    { code: "3865", name: "Winter White", r: 249, g: 247, b: 241, skip: true, count: 1 }
  ];
  const grid = [0, 0, 1, 1, 3, 0];
  // прямой (0,0)-(1,0) и диагональный (1,0)-(2,1)
  const lines = [{ c: 2, segs: [[0, 1], [1, 6]] }];
  return { w: 3, colors, grid, lines, count: 14, strands: X2, bought: new Set(), ...over };
}

test("список: крестики и бэкстич одного кода — одна строка, выключенная нитка выпадает", () => {
  const { rows } = Sh.buildList(scheme());
  assert.deepEqual(rows.map(r => r.code), ["310", "White"]);
  const r = rows[0];
  assert.equal(r.crosses, 3);
  assert.equal(r.bsStraight, 1);
  assert.equal(r.bsDiag, 1);
  assert.equal(r.onlyBs, false);
  assert.equal(r.name, "Black");
});

test("список: у кода выключен индекс крестиков — остаётся только бэкстич", () => {
  const sc = scheme();
  sc.colors[0].skip = true;
  const { rows } = Sh.buildList(sc);
  const r = rows.find(x => x.code === "310");
  assert.equal(r.crosses, 0);
  assert.equal(r.onlyBs, true);
});

test("список: нитка без расхода не попадает", () => {
  const sc = scheme({ grid: [0, 0, 0, 0, 3, 0] });
  assert.deepEqual(Sh.buildList(sc).rows.map(r => r.code), ["310"]);
});

test("список: крестики считаются по сетке, а не по count", () => {
  const { rows } = Sh.buildList(scheme());
  assert.equal(rows.find(r => r.code === "White").crosses, 2);
});

test("список: порядок как на стойке — числа, затем буквы", () => {
  const codes = ["3865", "White", "150", "B5200", "ecru"];
  const colors = codes.map(code => ({ code, name: code, r: 0, g: 0, b: 0 }));
  const { rows } = Sh.buildList({ w: 5, colors, grid: [0, 1, 2, 3, 4], lines: [], count: 14, strands: X2, bought: new Set() });
  assert.deepEqual(rows.map(r => r.code), ["150", "3865", "B5200", "ecru", "White"]);
});

test("список: куплено и итог считают только текущие строки", () => {
  const { rows, total } = Sh.buildList(scheme({ bought: new Set(["310", "999"]) }));
  assert.equal(rows.find(r => r.code === "310").bought, true);
  assert.equal(rows.find(r => r.code === "White").bought, false);
  assert.equal(total.bought, 1);
  assert.equal(total.colors, 2);
  assert.equal(total.skeins, rows.reduce((a, r) => a + r.skeins, 0));
});

test("CSV: BOM, ; и CRLF, кавычки экранируются", () => {
  const list = {
    rows: [
      { code: "310", name: 'a;b"c', crosses: 3, bsStraight: 1, bsDiag: 1, skeins: 1, bought: true, onlyBs: false },
      { code: "White", name: "White", crosses: 2, bsStraight: 0, bsDiag: 0, skeins: 1, bought: false, onlyBs: false }
    ],
    total: { colors: 2, skeins: 2, bought: 1 }
  };
  const csv = Sh.toCSV(list);
  assert.ok(csv.startsWith("﻿"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], "Код;Название;Крестики;Стежки бэкстича;Мотки;Куплено");
  assert.equal(lines[1], '310;"a;b""c";3;2;1;да');
  assert.equal(lines[2], "White;White;2;0;1;");
});

test("текст: заголовок, размер, строки, сложения и итог", () => {
  const list = {
    rows: [
      { code: "310", name: "Black", skeins: 2, bought: false, onlyBs: false },
      { code: "899", name: "Rose Medium", skeins: 1, bought: true, onlyBs: false },
      { code: "3371", name: "Black Brown", skeins: 1, bought: false, onlyBs: true }
    ],
    total: { colors: 3, skeins: 4, bought: 1 }
  };
  const meta = { name: "Кот", w: 100, h: 143, count: 14, strands: X2, hasLines: true };
  const t = Sh.toText(meta, list).split("\n");
  assert.equal(t[0], "Нитки DMC — Кот");
  assert.equal(t[1], "сетка 100×143 · 18,1×25,9 см · Aida 14");
  assert.equal(t[2], "крестики в 2 сложения, бэкстич в 1");
  assert.ok(t.includes("☐ DMC 310 Black — 2 мотка"));
  assert.ok(t.includes("☑ DMC 899 Rose Medium — 1 моток"));
  assert.ok(t.includes("☐ DMC 3371 Black Brown — 1 моток (бэкстич)"));
  assert.equal(t[t.length - 1], "Итого: 3 цвета, 4 мотка");

  const t2 = Sh.toText({ ...meta, hasLines: false }, list).split("\n");
  assert.equal(t2[2], "крестики в 2 сложения");
});

test("CSV: значение, похожее на формулу, не исполняется в Excel", () => {
  const row = (name) => ({ code: "310", name, crosses: 1, bsStraight: 0, bsDiag: 0, skeins: 1, bought: false, onlyBs: false });
  const list = { rows: ["=HYPERLINK(\"x\")", "+1", "-2", "@a", "ok"].map(row), total: { colors: 5, skeins: 5, bought: 0 } };
  const lines = Sh.toCSV(list).slice(1).split("\r\n").slice(1).map(l => l.split(";")[1]);
  assert.deepEqual(lines, ['"\'=HYPERLINK(""x"")"', "'+1", "'-2", "'@a", "ok"]);
});
