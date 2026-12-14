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


function buildRows(db) {
  const akun = [
    { k: "kib_a", nm: "Tanah (KIB A)" },
    { k: "kib_b", nm: "Peralatan dan Mesin (KIB B)" },
    { k: "kib_c", nm: "Gedung dan Bangunan (KIB C)" },
    { k: "kib_d", nm: "Jalan, Irigasi dan Jaringan (KIB D)" },
    { k: "kib_e", nm: "Aset Tetap Lainnya (KIB E)" },
    { k: "kib_f", nm: "Konstruksi Dalam Pengerjaan (KIB F)" },
    { k: "aset_tb", nm: "Aset Tidak Berwujud" },
    { k: "aset_rb", nm: "Aset Rusak Berat" },
    { k: "aset_mp", nm: "Aset Dimanfaatkan Pihak Lain" },
  ];
  const buildReklasifikasiKembali = () => "Reklasifikasi kembali (uji)";
  return new Function("db", "AKUN", "buildReklasifikasiKembali",
    extractFunction("getRows") + "\\n" + extractFunction("assetLabel") + "\\nreturn getRows;")(
      db, akun, buildReklasifikasiKembali);
}
function emptyMutationDb() {
  return { mut: {
    kib_a: [], kib_b: [], kib_c: [], kib_d: [], kib_e: [], kib_f: [],
    aset_tb: [], aset_rb: [], aset_mp: [],
  }};
}

{
  const db = emptyMutationDb();
  db.mut.kib_b.push({ id: "transfer-in", paired: true, transferRole: "IN", t: 100, k: 0 });
  const rows = buildRows(db)("kib_b");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].auto, true);
  assert.equal(rows[0].t, 100);
}

{
  const db = emptyMutationDb();
  db.mut.kib_a.push({
    id: "reclass-out", internalReclass: true, to: "kib_b",
    ur: "Nama aset asal", namaTujuan: "Nama aset tujuan", t: 0, k: 200,
  });
  const rows = buildRows(db);
  assert.equal(rows("kib_a")[0].k, 200);
  const incoming = rows("kib_b").find((row) => row.auto);
  assert.ok(incoming);
  assert.equal(incoming.t, 200);
  assert.equal(incoming.ur, "Nama aset tujuan");
}

{
  const db = emptyMutationDb();
  db.mut.kib_a.push({
    id: "to-mp", to: "aset_mp", jns: "Reklasifikasi Keluar - Sewa",
    pihakPemanfaat: "Penyewa Uji", t: 0, k: 300, desimal: 2,
  });
  const incoming = buildRows(db)("aset_mp").find((row) => row.auto);
  assert.ok(incoming);
  assert.equal(incoming.t, 300);
  assert.equal(incoming.pihakPemanfaat, "Penyewa Uji");
}

{
  const db = emptyMutationDb();
  db.mut.aset_mp.push({
    id: "return-mp", to: "kib_a", asal: "sewa", jns: "Pengembalian dari Sewa",
    t: 0, k: 300, desimal: 2,
  });
  const incoming = buildRows(db)("kib_a").find((row) => row.auto);
  assert.ok(incoming);
  assert.equal(incoming.t, 300);
  assert.equal(incoming.ur, "Reklasifikasi kembali (uji)");
}

process.stdout.write("OK: saldo, reconciliation, transfer, and reclassification cases passed.\\n");
