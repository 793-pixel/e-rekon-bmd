const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync("script.js", "utf8");

function extractFunctionAt(start, label) {
  assert.ok(start >= 0, label + " must exist");
  const open = source.indexOf("{", start);
  let depth = 0, quote = null, escaped = false, line = false, block = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    if (line) { if (ch === "\n") line = false; continue; }
    if (block) { if (ch === "*" && next === "/") { block = false; i++; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === "\\") { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "/" && next === "/") { line = true; i++; continue; }
    if (ch === "/" && next === "*") { block = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error("Could not extract " + label);
}
function extractAssigned(name) {
  const start = source.indexOf("window." + name + " = function");
  return extractFunctionAt(start, "window." + name);
}
function extractDeclared(name) {
  const start = source.indexOf("function " + name + "(");
  return extractFunctionAt(start, name);
}

function scope() {
  return { awal: {}, peng: {}, ket: {}, mut: { kib_a: [], kib_b: [] }, cat: {} };
}
function runImport(name, options) {
  const db = options.db;
  const alerts = [];
  let saves = 0, renders = 0, confirmations = 0, editIdx = 7;
  const window = {};
  class MockFileReader {
    readAsArrayBuffer() {
      this.onload({ target: { result: "mock-workbook" } });
    }
  }
  const XLSX = {
    read: () => ({ SheetNames: ["Sheet1"], Sheets: { Sheet1: {} } }),
    utils: { sheet_to_json: () => options.rows },
  };
  const ensureSkpdData = (id) => {
    if (!db.dataSkpd[id]) db.dataSkpd[id] = scope();
    return db.dataSkpd[id];
  };
  const excelRows = (_file, callback) => callback(options.rows);
  const normHeader = (v) => String(v || "").toLowerCase().replace(/[\s_\-().]/g, "").replace(/nip/g, "nip");
  const sharedHelpers = [
    "normalisasiHeaderExcel",
    "angkaExcelValue",
    "ambilExcelValue",
    "normalisasiKodeSatker",
    "validasiKelengkapanExcel",
  ].map(extractDeclared).join("\n");
  const fn = new Function(
    "window", "db", "XLSX", "FileReader", "ensureSkpdData", "sv", "render",
    "alert", "confirm", "excelRows", "normHeader", "editIdx",
    sharedHelpers + "\n" + extractAssigned(name) + "; return window." + name + ";"
  )(
    window, db, XLSX, MockFileReader, ensureSkpdData,
    () => { saves++; }, () => { renders++; },
    (message) => alerts.push(String(message)),
    () => { confirmations++; return true; },
    excelRows, normHeader, editIdx
  );
  const event = { target: { files: [{ name: name + ".xlsx" }], value: "selected" } };
  fn(event);
  return { db, alerts, saves, renders, confirmations, event };
}

function saldoRow(kode, nama, offset) {
  return {
    "Kode Satker": kode, "NAMA SATKER": nama, "PERSEDIAAN": 10 + offset,
    "TANAH": 100 + offset, "PERALATAN DAN MESIN": 200 + offset,
    "GEDUNG DAN BANGUNAN": 300 + offset, "JALAN, IRIGASI DAN JARINGAN": 400 + offset,
    "ASET TETAP LAINNYA": 500 + offset, "KONSTRUKSI DALAM PENGERJAAN": 600 + offset,
    "ASET RUSAK BERAT": 7 + offset, "ASET TIDAK BERWUJUD": 8 + offset,
    "SEWA": 9 + offset, "PINJAM PAKAI": 10 + offset, "PDAM": 11 + offset,
    "KETERANGAN": "Saldo awal " + nama,
  };
}

{
  const db = {
    skpd: [{ id: "A", kode: "001", nama: "SKPD A" }, { id: "B", kode: "002", nama: "SKPD B" }],
    dataSkpd: { A: scope(), B: scope() },
  };
  const result = runImport("importSaldoAwalExcel", { db, rows: [saldoRow("001", "SKPD A", 0), saldoRow("002", "SKPD B", 1)] });
  assert.equal(result.saves, 1);
  assert.equal(result.renders, 1);
  assert.equal(db.dataSkpd.A.awal.kib_a, 100);
  assert.equal(db.dataSkpd.B.awal.kib_b, 201);
  assert.equal(db.dataSkpd.A.awal.persediaan, 10);
  assert.equal(db.dataSkpd.A.awal.aset_mp, 30);
  assert.equal(db.dataSkpd.B.awal.aset_mp, 33);
  assert.equal(db.dataSkpd.A.awal.keterangan, "Saldo awal SKPD A");
}

{
  const db = { skpd: [{ id: "A", kode: "001", nama: "SKPD A" }, { id: "B", kode: "002", nama: "SKPD B" }], dataSkpd: { A: scope(), B: scope() } };
  const before = JSON.stringify(db.dataSkpd);
  const result = runImport("importSaldoAwalExcel", { db, rows: [saldoRow("001", "SKPD A", 0)] });
  assert.equal(result.saves, 0);
  assert.equal(JSON.stringify(db.dataSkpd), before);
  assert.ok(result.alerts.some((x) => x.includes("belum memuat seluruh SKPD")));
}

function simdaRow(kode, nama, offset) {
  return {
    "Kode Satker": kode, "NAMA SATKER": nama, "TANAH": 1000 + offset,
    "PERALATAN DAN MESIN": 2000 + offset, "GEDUNG DAN BANGUNAN": 3000 + offset,
    "JALAN, IRIGASI DAN JARINGAN": 4000 + offset, "ASET TETAP LAINNYA": 5000 + offset,
    "KONSTRUKSI DALAM PENGERJAAN": 6000 + offset, "JUMLAH": 21000 + offset,
    "ASET RUSAK BERAT": 70 + offset, "ASET TIDAK BERWUJUD": 80 + offset,
    "SEWA": 90 + offset, "PINJAM PAKAI": 100 + offset, "PDAM": 110 + offset,
    "JUMLAH ASET LAINNYA": 300 + offset, "KETERANGAN": "SIMDA " + nama,
  };
}

{
  const db = {
    skpd: [{ id: "A", kode: "001", nama: "Nama Master A" }, { id: "B", kode: "002", nama: "Nama Master B" }],
    simda: { rows: [{ masterOnly: true, kode: "001" }] },
  };
  const result = runImport("importSimdaExcel", { db, rows: [simdaRow("001", "Nama Excel A", 0), simdaRow("002", "Nama Excel B", 1)] });
  assert.equal(result.saves, 1);
  assert.equal(db.simda.rows.length, 3);
  assert.equal(db.simda.rows[0].nama_satker, "Nama Master A");
  assert.equal(db.simda.rows[1].nama_satker, "Nama Master B");
  assert.equal(db.simda.rows[0].tanah, 1000);
  assert.equal(db.simda.rows[1].tanah, 1001);
  assert.equal(db.simda.rows[0].masterOnly, undefined);
  assert.equal(db.simda.fileName, "importSimdaExcel.xlsx");
  assert.ok(db.simda.importedAt);
}

{
  const db = { skpd: [{ id: "A", kode: "001", nama: "SKPD A" }, { id: "B", kode: "002", nama: "SKPD B" }], simda: { rows: [{ masterOnly: true, kode: "001" }, { masterOnly: true, kode: "002" }] } };
  const before = JSON.stringify(db.simda);
  const result = runImport("importSimdaExcel", { db, rows: [simdaRow("001", "SKPD A", 0)] });
  assert.equal(result.saves, 0);
  assert.equal(JSON.stringify(db.simda), before);
  assert.ok(result.alerts.some((x) => x.includes("belum memuat seluruh SKPD")));
}

{
  const db = {
    id: { skpd: "B" },
    skpd: [
      { id: "A", kode: "001", nama: "SKPD A", ka: "", kaNip: "", pb: "", pbNip: "" },
      { id: "B", kode: "002", nama: "SKPD B", ka: "", kaNip: "", pb: "", pbNip: "" },
    ],
    dataSkpd: {
      A: scope(),
      B: scope(),
      C: Object.assign(scope(), { mut: { kib_a: [{ transferId: "TRF-OLD" }], kib_b: [] } }),
    },
    simda: { rows: [
      { kode: "001", nama_satker: "SKPD A", masterOnly: false, tanah: 777 },
      { kode: "002", nama_satker: "SKPD B", masterOnly: true, tanah: 0 },
    ] },
  };
  db.dataSkpd.A.mut.kib_a.push({ transferId: "TRF-OLD" });
  const rows = [
    { "Kode Satker": "001", "Nama SKPD": "SKPD A Baru", "Kepala SKPD": "Kepala A", "NIP Kepala": "1", "Pengurus Barang": "PB A", "NIP Pengurus": "2" },
    { "Kode Satker": "004", "Nama SKPD": "SKPD D", "Kepala SKPD": "Kepala D", "NIP Kepala": "3", "Pengurus Barang": "PB D", "NIP Pengurus": "4" },
  ];
  const result = runImport("importMasterSkpdExcel", { db, rows });
  assert.equal(result.saves, 1);
  assert.equal(result.renders, 1);
  assert.deepEqual(db.skpd.map((x) => x.kode), ["001", "002", "004"]);
  assert.equal(db.skpd[0].id, "A");
  assert.equal(db.skpd[0].nama, "SKPD A Baru");
  assert.ok(db.dataSkpd.A);
  assert.ok(db.dataSkpd.B && db.dataSkpd.C);
  assert.equal(db.dataSkpd.A.mut.kib_a.length, 1);
  assert.equal(db.simda.rows.length, 2);
  assert.equal(db.simda.rows[0].masterOnly, false);
  assert.equal(db.simda.rows[0].tanah, 777);
  assert.equal(db.simda.rows[0].nama_satker, "SKPD A Baru");
  assert.equal(db.simda.rows[1].masterOnly, true);
  assert.equal(db.simda.rows[1].kode, "002");
  assert.equal(db.simda.rows[2].masterOnly, true);
  assert.equal(db.simda.rows[2].kode, "004");
  assert.equal(db.id.skpd, "B");
}

assert.ok(!source.includes("downloadSimdaTemplate"), "obsolete SIMDA template helper must stay removed");
process.stdout.write("OK: Saldo Awal, SIMDA, and Master SKPD import scenarios passed.\n");
