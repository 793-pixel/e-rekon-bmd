const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync("script.js", "utf8");
const start = source.indexOf("function mapBarisMutasi(jns) {");
const endMarker = "\n}\n\nfunction buildHalamanBA";
const end = source.indexOf(endMarker, start);
assert.ok(start >= 0 && end > start, "mapBarisMutasi source must exist");
const definition = source.slice(start, end + 2);
const mapBarisMutasi = new Function(definition + "; return mapBarisMutasi;")();

const cases = [
  ["Pengadaan Baru (Belanja Modal)", "1a_lra"],
  ["Pengadaan Baru (Belanja Modal JKN)", "1j"],
  ["Pengadaan Baru (Belanja Modal BOS)", "1j"],
  ["Pengadaan Baru (Belanja Modal BLUD)", "1j"],
  ["Hibah Masuk", "1b"],
  ["Penghapusan / Pemindahtanganan", "7a"],
  ["Penghapusan / Rusak", "7f"],
  ["Transfer Keluar (Mutasi Antar-SKPD)", "2a"],
  ["Reklasifikasi Keluar ke Aset Rusak Berat", "5"],
  ["Koreksi Kurang", "6"],
  ["Pemakaian / Penyaluran Persediaan", "4"],
  ["Penghapusan (Putusan Pengadilan)", "7c"],
  ["Putusan Pengadilan", "1e"],
  ["Perubahan Status Penggunaan", "7b"],
  ["Pemusnahan", "7e"],
  ["Pengalihan Barang", "2a"],
  ["Peraturan Kepala Daerah", "7d"],
  ["Pengadaan / Pembelian Persediaan", "1a_lra"],
];

for (const [label, expected] of cases) {
  assert.equal(mapBarisMutasi(label), expected, label);
}
process.stdout.write("OK: " + cases.length + " mapBarisMutasi cases passed.\n");
