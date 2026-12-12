/* Список ниток для покупки: размер вышивки, оценка мотков, строки, текст и CSV.
   Без DOM — тестируется node --test. Формулы — openspec/changes/thread-shopping/design.md. */
(function (root) {
  "use strict";
  // расход одного сложения на стежок, в сторонах клетки (лицо + изнанка + переходы)
  const CROSS = 6.4, BS_STRAIGHT = 2.7, BS_DIAG = 3.8;
  const RESERVE = 1.2;          // запас на закрепки и хвосты
  const SKEIN_CM = 4800;        // моток DMC: 8 м × 6 сложений
  const DEF_STRANDS = { x: 2, bs: 1 };

  const sizeCm = (w, h, count) => ({ w: w * 2.54 / count, h: h * 2.54 / count });
  const fmtCm = v => v.toFixed(1).replace(".", ",");
  function sizeLine(w, h, count) {
    const s = sizeCm(w, h, count);
    return `сетка ${w}×${h} · ${fmtCm(s.w)}×${fmtCm(s.h)} см · Aida ${count}`;
  }

  function skeins(crosses, bsStraight, bsDiag, count, strands) {
    const s = 2.54 / count;
    const len = CROSS * s * crosses * strands.x + (BS_STRAIGHT * s * bsStraight + BS_DIAG * s * bsDiag) * strands.bs;
    return Math.max(1, Math.ceil(len * RESERVE / SKEIN_CM));
  }

  function plural(n, forms = ["моток", "мотка", "мотков"]) {
    const d = n % 10, dd = n % 100;
    if (d === 1 && dd !== 11) return forms[0];
    if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return forms[1];
    return forms[2];
  }
  const COLOR_FORMS = ["цвет", "цвета", "цветов"];

  const okStrand = v => Number.isInteger(v) && v >= 1 && v <= 3;
  function normStrands(v) {
    const o = v && typeof v === "object" ? v : {};
    return { x: okStrand(o.x) ? o.x : DEF_STRANDS.x, bs: okStrand(o.bs) ? o.bs : DEF_STRANDS.bs };
  }

  function normBuy(v, colors) {
    if (!Array.isArray(v)) return [];
    const known = new Set(colors.map(c => String(c.code)));
    const out = [];
    for (const x of v) {
      if (typeof x !== "string") continue;
      const code = x.slice(0, 16);
      if (known.has(code) && !out.includes(code)) out.push(code);
    }
    return out;
  }

  // числовые коды — по числу, остальные после них, по алфавиту без регистра
  function codeOrder(a, b) {
    const na = /^\d+$/.test(a), nb = /^\d+$/.test(b);
    if (na && nb) return Number(a) - Number(b);
    if (na !== nb) return na ? -1 : 1;
    return a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0;
  }

  function buildList({ w, colors, grid, lines, count, strands, bought }) {
    const crosses = new Array(colors.length).fill(0);
    for (let i = 0; i < grid.length; i++) crosses[grid[i]]++;
    const straight = new Array(colors.length).fill(0), diag = new Array(colors.length).fill(0);
    for (const l of lines) for (const [n1, n2] of l.segs) {
      const dx = n1 % (w + 1) !== n2 % (w + 1), dy = Math.floor(n1 / (w + 1)) !== Math.floor(n2 / (w + 1));
      if (dx && dy) diag[l.c]++; else straight[l.c]++;
    }
    const byCode = new Map();
    colors.forEach((c, i) => {
      if (c.skip) return;
      const code = String(c.code);
      let r = byCode.get(code);
      if (!r) { r = { code, name: c.name, r: c.r, g: c.g, b: c.b, crosses: 0, bsStraight: 0, bsDiag: 0 }; byCode.set(code, r); }
      r.crosses += crosses[i]; r.bsStraight += straight[i]; r.bsDiag += diag[i];
    });
    const rows = [...byCode.values()]
      .filter(r => r.crosses + r.bsStraight + r.bsDiag > 0)
      .sort((a, b) => codeOrder(a.code, b.code));
    for (const r of rows) {
      r.onlyBs = r.crosses === 0;
      r.skeins = skeins(r.crosses, r.bsStraight, r.bsDiag, count, strands);
      r.bought = bought.has(r.code);
    }
    const total = {
      colors: rows.length,
      skeins: rows.reduce((a, r) => a + r.skeins, 0),
      bought: rows.filter(r => r.bought).length
    };
    return { rows, total };
  }

  const skeinText = n => `${n} ${plural(n)}`;

  function toText(meta, list) {
    const out = [`Нитки DMC — ${meta.name}`, sizeLine(meta.w, meta.h, meta.count),
      `крестики в ${meta.strands.x} ${plural(meta.strands.x, ["сложение", "сложения", "сложений"])}` +
        (meta.hasLines ? `, бэкстич в ${meta.strands.bs}` : ""), ""];
    for (const r of list.rows)
      out.push(`${r.bought ? "☑" : "☐"} DMC ${r.code} ${r.name} — ${skeinText(r.skeins)}${r.onlyBs ? " (бэкстич)" : ""}`);
    out.push("", `Итого: ${list.total.colors} ${plural(list.total.colors, COLOR_FORMS)}, ${skeinText(list.total.skeins)}`);
    return out.join("\n");
  }

  // имя из импортированного файла может начинаться с «=» — Excel исполнил бы его как формулу
  function csvField(v) {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function toCSV(list) {
    const rows = [["Код", "Название", "Крестики", "Стежки бэкстича", "Мотки", "Куплено"]];
    for (const r of list.rows)
      rows.push([r.code, r.name, r.crosses, r.bsStraight + r.bsDiag, r.skeins, r.bought ? "да" : ""]);
    return "﻿" + rows.map(r => r.map(csvField).join(";")).join("\r\n");
  }

  const api = { sizeCm, fmtCm, sizeLine, skeins, plural, normStrands, normBuy, buildList, toText, toCSV };
  root.Shopping = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
