const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("script.js", "utf8");
function extractAssigned(name) {
  const start = source.indexOf("window." + name + " = function");
  assert.ok(start >= 0, "window." + name + " must exist");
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
  throw new Error("Could not extract " + name);
}

function setup(options = {}) {
  const original = { marker: "DATA-AKTIF-LAMA", skpd: [{ id: "old", kode: "001", nama: "SKPD Lama" }], simda: { rows: [{ kode: "001", tanah: 123 }] } };
  const alerts = [];
  let saves = 0, renders = 0, attaches = 0, confirms = 0;
  const window = { EREKON_CURRENT_USER: { role: "admin" } };
  class FileReaderMock {
    readAsText(file) { this.onload({ target: { result: file.content } }); }
  }
  window.EREKON_WAIT_FOR_SAVE = options.saveResult === "failure"
    ? callback => callback(false, new Error("simulated save failure"))
    : callback => callback(true);
  const context = {
    window, db: original, FileReader: FileReaderMock,
    validasiStrukturDb: () => options.valid === undefined ? true : options.valid,
    attachScopeGetters: () => { attaches++; },
    sv: () => { saves++; },
    render: () => { renders++; },
    alert: message => alerts.push(String(message)),
    confirm: () => { confirms++; return true; },
    console
  };
  vm.runInNewContext(extractAssigned("impJSON"), context);
  const event = { target: { files: [{ name: "E-REKON-BMD-Backup-test.json", content: options.content || "{ broken json" }], value: "selected" } };
  window.impJSON(event);
  return { context, original, alerts, saves, renders, attaches, confirms, event };
}

// 1. Malformed JSON must be rejected before touching or saving active data.
{
  const t = setup();
  assert.equal(t.context.db, t.original);
  assert.equal(t.saves, 0);
  assert.equal(t.renders, 0);
  assert.equal(t.confirms, 0);
  assert.ok(t.alerts.some(x => /JSON rusak atau tidak valid/.test(x)));
  assert.equal(t.event.target.value, "");
}

// 2. A valid JSON document with an invalid database shape must also be rejected.
{
  const t = setup({ content: JSON.stringify({ unexpected: true }), valid: false });
  assert.equal(t.context.db, t.original);
  assert.equal(t.saves, 0);
  assert.equal(t.renders, 0);
  assert.equal(t.confirms, 0);
  assert.ok(t.alerts.some(x => /Struktur file bukan backup/.test(x)));
  assert.equal(t.event.target.value, "");
}

// 3. If Supabase confirmation fails after applying a valid restore, the old database is reinstated.
{
  const replacement = { skpd: [{ id: "new", kode: "999", nama: "SKPD Baru" }], simda: { rows: [{ kode: "999", masterOnly: false }] } };
  const t = setup({ content: JSON.stringify(replacement), valid: true, saveResult: "failure" });
  assert.equal(t.context.db, t.original);
  assert.equal(t.context.db.marker, "DATA-AKTIF-LAMA");
  assert.equal(t.saves, 2, "attempt restore save, then save the restored original data");
  assert.equal(t.renders, 2, "render replacement, then render restored original data");
  assert.equal(t.attaches, 2, "reattach scope getters after apply and rollback");
  assert.ok(t.alerts.some(x => /Data sebelumnya dipulihkan di aplikasi/.test(x)));
  assert.equal(t.event.target.value, "");
}

process.stdout.write("OK: malformed restore, invalid structure, and failed-save rollback preserve active data.\n");
