/**
 * E-REKON BMD — Sinkronisasi otomatis Google Sheets ke Supabase.
 * Sheet sumber tetap privat. Jalankan pasangPemicuSinkronisasi() satu kali.
 *
 * Simpan EREKON_SHEETS_SYNC_SECRET pada Project Settings > Script properties.
 * Nilainya harus sama dengan secret EREKON_SHEETS_SYNC_SECRET di Supabase.
 */
const EREKON_SPREADSHEET_ID = "1w1iV10uirN67UnG4vSPKsHG4ZXnNHr9lgnS9xbF43bw";
const EREKON_SHEET_ID = 1468340300; // gid dari tautan spreadsheet baru
const EREKON_FIRST_ROW = 10;
const EREKON_FIRST_COLUMN = 2; // B
const EREKON_COLUMN_COUNT = 17; // B:R
const EREKON_API_URL = "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-api";

/** Jalankan satu kali untuk memasang sinkronisasi saat edit + pemeriksaan berkala 1 menit. */
function pasangPemicuSinkronisasi() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("EREKON_SHEETS_SYNC_SECRET")) {
    throw new Error("Isi Script property EREKON_SHEETS_SYNC_SECRET terlebih dahulu.");
  }
  const handlers = ["sinkronkanSaldoAkhirErekon", "alirkanPerubahanKeErekon"];
  ScriptApp.getProjectTriggers()
    .filter(t => handlers.includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("alirkanPerubahanKeErekon")
    .forSpreadsheet(EREKON_SPREADSHEET_ID).onEdit().create();
  ScriptApp.newTrigger("sinkronkanSaldoAkhirErekon").timeBased().everyMinutes(1).create();
  sinkronkanSaldoAkhirErekon();
}

/** Dipanggil otomatis saat admin mengedit sheet mana pun dalam workbook. */
function alirkanPerubahanKeErekon(e) {
  // Beri waktu singkat agar formula pada sheet saldo akhir selesai dihitung ulang.
  Utilities.sleep(3000);
  sinkronkanSaldoAkhirErekon();
}

/** Dapat dijalankan manual; sinkronisasi hanya mengirim ulang jika isi data berubah. */
function sinkronkanSaldoAkhirErekon() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("EREKON_SHEETS_SYNC_SECRET");
    if (!secret) throw new Error("Script property EREKON_SHEETS_SYNC_SECRET belum diisi.");
    const ss = SpreadsheetApp.openById(EREKON_SPREADSHEET_ID);
    const sheet = ss.getSheetById(EREKON_SHEET_ID);
    if (!sheet) throw new Error("Sheet dengan ID " + EREKON_SHEET_ID + " tidak ditemukan.");
    const lastRow = sheet.getLastRow();
    if (lastRow < EREKON_FIRST_ROW) throw new Error("Belum ada data mulai baris 10.");
    const values = sheet.getRange(
      EREKON_FIRST_ROW, EREKON_FIRST_COLUMN,
      lastRow - EREKON_FIRST_ROW + 1, EREKON_COLUMN_COUNT
    ).getValues();
    const rows = values.filter(row => String(row[0] ?? "").trim()); // Abaikan baris total/keterangan tanpa Kode Satker.
    if (!rows.length) throw new Error("Tidak ada baris SKPD untuk disinkronkan.");
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rows));
    const dataHash = Utilities.base64Encode(digest);
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty("EREKON_LAST_SYNC_HASH") === dataHash) {
      console.log("Tidak ada perubahan saldo; sinkronisasi dilewati.");
      return;
    }
    const response = UrlFetchApp.fetch(EREKON_API_URL, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ action: "syncSimdaFromSheets", syncSecret: secret, rows }),
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    const body = response.getContentText();
    let result;
    try { result = JSON.parse(body); } catch (_) { throw new Error("Respons server tidak valid (HTTP " + status + ")."); }
    if (status < 200 || status >= 300 || !result.ok) {
      throw new Error(result.message || ("Sinkronisasi gagal (HTTP " + status + ")."));
    }
    props.setProperty("EREKON_LAST_SYNC_HASH", dataHash);
    console.log("Sinkronisasi E-REKON berhasil: " + result.rows + " SKPD; revisi " + result.revision);
  } finally {
    lock.releaseLock();
  }
}
