/**
 * E-REKON BMD — Sinkronisasi otomatis Google Sheets ke Supabase.
 * Sheet sumber tetap privat. Jalankan pasangPemicuSinkronisasi() satu kali.
 *
 * Simpan EREKON_SHEETS_SYNC_SECRET pada Project Settings > Script properties.
 * Nilainya harus sama dengan secret EREKON_SHEETS_SYNC_SECRET di Supabase.
 */
const EREKON_SPREADSHEET_ID = "1NNPMbw6BHyxeJ2sLlg0ZARej35dBnWPBfS53Vl2-ATo";
const EREKON_SHEET_NAME = "Saldo Akhir AT (2026)";
const EREKON_FIRST_ROW = 10;
const EREKON_FIRST_COLUMN = 2; // B
const EREKON_COLUMN_COUNT = 17; // B:R
const EREKON_API_URL = "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-api";

/** Jalankan satu kali untuk memasang pemicu otomatis setiap 5 menit. */
function pasangPemicuSinkronisasi() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("EREKON_SHEETS_SYNC_SECRET")) {
    throw new Error("Isi Script property EREKON_SHEETS_SYNC_SECRET terlebih dahulu.");
  }
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === "sinkronkanSaldoAkhirErekon")
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sinkronkanSaldoAkhirErekon").timeBased().everyMinutes(5).create();
  sinkronkanSaldoAkhirErekon();
}

/** Dapat dijalankan manual untuk pengujian; pemicu otomatis memanggil fungsi yang sama. */
function sinkronkanSaldoAkhirErekon() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const secret = PropertiesService.getScriptProperties().getProperty("EREKON_SHEETS_SYNC_SECRET");
    if (!secret) throw new Error("Script property EREKON_SHEETS_SYNC_SECRET belum diisi.");
    const ss = SpreadsheetApp.openById(EREKON_SPREADSHEET_ID);
    const sheet = ss.getSheetByName(EREKON_SHEET_NAME);
    if (!sheet) throw new Error('Sheet "' + EREKON_SHEET_NAME + '" tidak ditemukan.');
    const lastRow = sheet.getLastRow();
    if (lastRow < EREKON_FIRST_ROW) throw new Error("Belum ada data mulai baris 10.");
    const values = sheet.getRange(
      EREKON_FIRST_ROW, EREKON_FIRST_COLUMN,
      lastRow - EREKON_FIRST_ROW + 1, EREKON_COLUMN_COUNT
    ).getValues();
    const rows = values.filter(row => String(row[0] ?? "").trim() || String(row[1] ?? "").trim());
    if (!rows.length) throw new Error("Tidak ada baris SKPD untuk disinkronkan.");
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
    console.log("Sinkronisasi E-REKON berhasil: " + result.rows + " SKPD; revisi " + result.revision);
  } finally {
    lock.releaseLock();
  }
}
