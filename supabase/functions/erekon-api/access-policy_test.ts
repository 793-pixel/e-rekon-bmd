import { isAllowedOrigin, isAllowedRequestOrigin, operatorSnapshotAllowed, validSnapshot } from "./access-policy.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
function baseSnapshot(selected = "A") {
  const ids = ["A", "B", "C"];
  const dataSkpd: Record<string, Record<string, unknown>> = {};
  for (const id of ids) {
    dataSkpd[id] = {
      awal: { kib_a: 0 },
      peng: { kib_a: 0 },
      ket: { kib_a: "" },
      mut: { kib_a: [], persediaan: [], aset_mp: [] },
      cat: { kib_a: "" },
    };
  }
  const snapshot: Record<string, unknown> = {
    id: { skpd: selected, no: "", tgl: "2026-12-31", per: "SEMESTER II", tmp: "BKAD" },
    pj: { inst: "BKAD", kaNama: "", kaNip: "", kbNama: "", kbNip: "" },
    skpd: ids.map((id, index) => ({ id, kode: "00" + (index + 1), nama: "SKPD " + id })),
    awal: { kib_a: 0 },
    peng: { kib_a: 0 },
    ket: { kib_a: "" },
    mut: { kib_a: [], persediaan: [], aset_mp: [] },
    cat: { kib_a: "" },
    simda: { rows: [] },
    dataSkpd,
  };
  syncRoot(snapshot);
  return snapshot;
}
function syncRoot(snapshot: Record<string, unknown>) {
  const id = String((snapshot.id as Record<string, unknown>).skpd);
  const active = (snapshot.dataSkpd as Record<string, Record<string, unknown>>)[id];
  for (const key of ["awal", "peng", "ket", "mut", "cat"]) {
    snapshot[key] = clone(active[key]);
  }
}
function transferOut(destination = "B") {
  return {
    id: "tx-1",
    transferId: "TRF-1",
    transferRole: "OUT",
    tgl: "2026-12-01",
    dok: "BAST-1",
    ur: "Aset uji",
    jns: "Transfer Keluar (Mutasi Antar-SKPD)",
    t: 0,
    k: 500,
    desimal: 2,
    nilRaw: "500",
    toSkpdId: destination,
  };
}
function transferIn(source = "A") {
  return {
    id: "tx-1-IN",
    transferId: "TRF-1",
    transferRole: "IN",
    fromSkpdId: source,
    tgl: "2026-12-01",
    dok: "BAST-1",
    ur: "Aset uji",
    jns: "Transfer Masuk (Mutasi Antar-SKPD)",
    t: 500,
    k: 0,
    desimal: 2,
    nilRaw: "500",
    paired: true,
  };
}

Deno.test("operator can save a mutation in the selected SKPD", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a.push({
    id: "m-1", tgl: "2026-12-01", dok: "BAST-2", ur: "Aset baru", jns: "Pengadaan Baru", t: 100, k: 0,
  });
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "selected-SKPD mutation should be allowed");
});

Deno.test("operator can switch SKPD without changing protected data", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  (next.id as Record<string, unknown>).skpd = "B";
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "changing only the active SKPD selector and its root aliases should be allowed");
});

Deno.test("operator can switch SKPD and edit only that SKPD's allowed saldo akhir", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  (next.id as Record<string, unknown>).skpd = "B";
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.B.peng as Record<string, number>).kib_a = 750;
  (scopes.B.cat as Record<string, string>).kib_a = "Sudah diperiksa";
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "selected SKPD's allowed balance and note should remain editable after switching");
});

Deno.test("operator can update BAR number, date, and period", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const identity = next.id as Record<string, unknown>;
  identity.no = "BAR-OP-001";
  identity.tgl = "2026-12-15";
  identity.per = "TAHUNAN";
  assert(operatorSnapshotAllowed(before, next), "operator BAR identity fields should be editable");
});

Deno.test("operator cannot change official institution identity", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  (next.id as Record<string, unknown>).tmp = "Institusi lain";
  assert(!operatorSnapshotAllowed(before, next), "official institution identity must remain admin-only");
});

Deno.test("operator can save inventory mutation values", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).persediaan = [{
    id: "persediaan-1", tgl: "2026-12-15", dok: "INV-1",
    ur: "Pengadaan persediaan", jns: "Pengadaan / Pembelian Persediaan", t: 250, k: 0,
  }];
  (scopes.A.mut as Record<string, unknown[]>).aset_mp = [{
    id: "aset-mp-1", tgl: "2026-12-15", dok: "BAST-2",
    ur: "Pemanfaatan aset", jns: "Reklasifikasi Keluar - Pinjam Pakai", t: 0, k: 125,
  }];
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "inventory and utilized-by-third-party mutations should be editable");
});

Deno.test("operator cannot change another SKPD balance or note", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.B.peng as Record<string, number>).kib_a = 900;
  assert(!operatorSnapshotAllowed(before, next), "another SKPD balance change must be rejected");
});

Deno.test("operator cannot add an unrelated mutation to another SKPD", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.B.mut as Record<string, unknown[]>).kib_a.push({ id: "foreign", t: 10, k: 0 });
  assert(!operatorSnapshotAllowed(before, next), "unrelated cross-SKPD mutation must be rejected");
});

Deno.test("operator can create a transfer with its exact automatic destination pair", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  (scopes.B.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "valid paired transfer should be allowed");
});

Deno.test("operator cannot save a transfer with a mismatched destination amount", () => {
  const before = baseSnapshot("A");
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  const pair = transferIn("A");
  pair.t = 499;
  (scopes.B.mut as Record<string, unknown[]>).kib_a.push(pair);
  syncRoot(next);
  assert(!operatorSnapshotAllowed(before, next), "mismatched pair must be rejected");
});

Deno.test("destination operator can edit its own mutation without changing the incoming pair", () => {
  const before = baseSnapshot("B");
  const oldScopes = before.dataSkpd as Record<string, Record<string, unknown>>;
  (oldScopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  (oldScopes.B.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(before);
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.B.mut as Record<string, unknown[]>).kib_a.push({
    id: "m-2", tgl: "2026-12-02", dok: "BAST-3", ur: "Aset baru", jns: "Pengadaan Baru", t: 200, k: 0,
  });
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "destination operator's own mutation should be allowed");
});

Deno.test("destination operator cannot edit or delete an automatic incoming transfer row", () => {
  const before = baseSnapshot("B");
  const oldScopes = before.dataSkpd as Record<string, Record<string, unknown>>;
  (oldScopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  (oldScopes.B.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(before);
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.B.mut as Record<string, unknown[]>).kib_a[0] = { ...transferIn("A"), t: 1 };
  syncRoot(next);
  assert(!operatorSnapshotAllowed(before, next), "incoming paired row must be immutable at destination");
});

Deno.test("operator can delete a source transfer only when its destination pair is also removed", () => {
  const before = baseSnapshot("A");
  const oldScopes = before.dataSkpd as Record<string, Record<string, unknown>>;
  (oldScopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  (oldScopes.B.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(before);
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a = [];
  (scopes.B.mut as Record<string, unknown[]>).kib_a = [];
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "source and counterpart deletion should be allowed together");
});


Deno.test("existing transfer pairs remain valid after JSONB key reordering", () => {
  const before = baseSnapshot("A");
  const oldScopes = before.dataSkpd as Record<string, Record<string, unknown>>;
  (oldScopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  const pair = transferIn("A");
  const reorderedPair = Object.fromEntries(Object.entries(pair).sort(([a], [b]) => a.localeCompare(b)));
  (oldScopes.B.mut as Record<string, unknown[]>).kib_a.push(reorderedPair);
  syncRoot(before);
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a.push({
    id: "m-3", tgl: "2026-12-03", dok: "BAST-4", ur: "Aset lain", jns: "Pengadaan Baru", t: 300, k: 0,
  });
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "existing transfer pair should survive key reordering");
});

Deno.test("operator can move a transfer to a different destination with one matching pair", () => {
  const before = baseSnapshot("A");
  const oldScopes = before.dataSkpd as Record<string, Record<string, unknown>>;
  (oldScopes.A.mut as Record<string, unknown[]>).kib_a.push(transferOut("B"));
  (oldScopes.B.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(before);
  const next = clone(before);
  const scopes = next.dataSkpd as Record<string, Record<string, unknown>>;
  (scopes.A.mut as Record<string, unknown[]>).kib_a[0] = transferOut("C");
  (scopes.B.mut as Record<string, unknown[]>).kib_a = [];
  (scopes.C.mut as Record<string, unknown[]>).kib_a.push(transferIn("A"));
  syncRoot(next);
  assert(operatorSnapshotAllowed(before, next), "transfer destination change should preserve a single pair");
});


Deno.test("API CORS allows the dedicated Supabase preview origin", () => {
  assert(isAllowedOrigin("https://cdctygruztogbklmjtne.supabase.co", "", "https://cdctygruztogbklmjtne.supabase.co"), "project preview origin should be allowed");
});
Deno.test("API CORS allows a configured dedicated app origin", () => {
  assert(isAllowedOrigin("https://bmd.example.go.id", "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co"), "configured app origin should be allowed");
});
Deno.test("API CORS permits only the exact pinned raw.githack preview path", () => {
  const origin = "https://raw.githack.com";
  const appPath = "https://raw.githack.com/793-pixel/e-rekon-bmd/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/index.html";
  const attackerPath = "https://raw.githack.com/attacker/other-repo/main/index.html";
  assert(isAllowedOrigin(origin, "", "https://cdctygruztogbklmjtne.supabase.co"), "shared CDN preflight must pass");
  assert(isAllowedRequestOrigin(origin, appPath, "", "https://cdctygruztogbklmjtne.supabase.co"), "exact pinned app path should be allowed");
  assert(!isAllowedRequestOrigin(origin, attackerPath, "", "https://cdctygruztogbklmjtne.supabase.co"), "other repository path must be rejected");
  assert(!isAllowedRequestOrigin(origin, null, "", "https://cdctygruztogbklmjtne.supabase.co"), "missing referer must be rejected");
});
Deno.test("API CORS rejects unrelated and missing origins", () => {
  assert(!isAllowedOrigin("https://attacker.example", "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co"), "unrelated origin must be rejected");
  assert(!isAllowedOrigin(null, "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co"), "missing origin must be rejected");
});


Deno.test("validSnapshot accepts the current complete SKPD and SIMDA identity structure", () => {
  const snapshot = baseSnapshot();
  const skpd = snapshot.skpd as Array<Record<string, unknown>>;
  (snapshot.simda as Record<string, unknown>).rows = skpd.map((row) => ({
    masterOnly: true,
    kode: row.kode,
    nama_satker: row.nama,
    tanah: 0,
  }));
  assert(validSnapshot(snapshot), "complete master-only identity snapshot should be valid");
});
Deno.test("validSnapshot rejects missing per-SKPD scope", () => {
  const snapshot = baseSnapshot();
  delete (snapshot.dataSkpd as Record<string, unknown>).B;
  assert(!validSnapshot(snapshot), "every master SKPD must have a scoped data object");
});
Deno.test("validSnapshot rejects duplicate SKPD codes", () => {
  const snapshot = baseSnapshot();
  (snapshot.skpd as Array<Record<string, unknown>>)[1].kode = "001";
  assert(!validSnapshot(snapshot), "duplicate master codes must be rejected");
});
Deno.test("validSnapshot rejects SIMDA identity mismatch", () => {
  const snapshot = baseSnapshot();
  const skpd = snapshot.skpd as Array<Record<string, unknown>>;
  (snapshot.simda as Record<string, unknown>).rows = skpd.map((row) => ({
    masterOnly: true, kode: row.kode, nama_satker: row.nama, tanah: 0,
  }));
  ((snapshot.simda as Record<string, unknown>).rows as Array<Record<string, unknown>>)[0].nama_satker = "Nama berbeda";
  assert(!validSnapshot(snapshot), "SIMDA identity must match master SKPD by code and name");
});
Deno.test("validSnapshot rejects incomplete SIMDA coverage", () => {
  const snapshot = baseSnapshot();
  const first = (snapshot.skpd as Array<Record<string, unknown>>)[0];
  (snapshot.simda as Record<string, unknown>).rows = [{
    masterOnly: true, kode: first.kode, nama_satker: first.nama, tanah: 0,
  }];
  assert(!validSnapshot(snapshot), "SIMDA rows must cover all SKPD when populated");
});
