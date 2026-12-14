const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync("script.js", "utf8");

function extractFunction(name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, "function " + name + " must exist");
  const open = source.indexOf("{", start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    if (lineComment) {
      if (ch === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === "*" && next === "/") { blockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "/" && next === "/") { lineComment = true; i++; continue; }
    if (ch === "/" && next === "*") { blockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Could not extract function " + name);
}

const round4 = extractFunction("round4");
const saldoSimdaSource = extractFunction("saldoSimda");
const rekapSource = extractFunction("rekap");
function build(db) {
  const getRows = (key) => (db.mut && db.mut[key]) || [];
  return new Function("db", "getRows", round4 + "\n" + saldoSimdaSource + "\n" + rekapSource +
    "\nreturn { saldoSimda, rekap };")(db, getRows);
}

function makeDb(simdaRow) {
  return {
    id: { skpd: "A" },
    skpd: [{ id: "A", kode: "001", nama: "SKPD A" }],
    simda: { rows: simdaRow ? [simdaRow] : [] },
    awal: { persediaan: 100, kib_a: 100, kib_b: 200, aset_mp: 50, aset_rb: 20, aset_tb: 10 },
    peng: { persediaan: 125, kib_a: 500, kib_b: 600, aset_mp: 60, aset_rb: 30, aset_tb: 15 },
    mut: {
      persediaan: [{ t: 50, k: 25 }],
      kib_a: [{ t: 50, k: 20 }],
      kib_b: [],
      aset_mp: [],
      aset_rb: [],
      aset_tb: [],
    },
  };
}

{
  const db = makeDb({ kode: "001", tanah: 700, peralatan_mesin: 800, sewa: 10, pinjam_pakai: 20, pdam: 30 });
  const { saldoSimda, rekap } = build(db);
  assert.equal(saldoSimda("kib_a"), 700);
  assert.equal(saldoSimda("kib_b"), 800);
  assert.equal(saldoSimda("aset_mp"), 60);
  assert.equal(rekap("kib_a").ap, 130);
  assert.equal(rekap("kib_a").ag, 700);
  assert.equal(rekap("kib_a").sel, -570);
}

{
  const db = makeDb({ masterOnly: true, kode: "001", tanah: 0 });
  const { saldoSimda, rekap } = build(db);
  assert.equal(saldoSimda("kib_a"), null);
  assert.equal(rekap("kib_a").ag, 500);
}

{
  const db = makeDb({ kode: "001", tanah: 999, persediaan: 999 });
  const { saldoSimda, rekap } = build(db);
  assert.equal(saldoSimda("persediaan"), null);
  assert.equal(rekap("persediaan").ap, 125);
  assert.equal(rekap("persediaan").ag, 125);
}

{
  const db = makeDb({ kode: "001", aset_rb: 41, aset_tb: 42, sewa: 1, pinjam_pakai: 2, pdam: 3 });
  const { saldoSimda } = build(db);
  assert.equal(saldoSimda("aset_rb"), 41);
  assert.equal(saldoSimda("aset_tb"), 42);
  assert.equal(saldoSimda("aset_mp"), 6);
}

process.stdout.write("OK: saldoSimda and rekap accounting cases passed.\n");
