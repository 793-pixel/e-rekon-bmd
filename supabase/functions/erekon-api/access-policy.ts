const SHARED_PREVIEW_CDN_ORIGIN = "https://raw.githack.com";
const AUDITED_PREVIEW_PATH = "/793-pixel/e-rekon-bmd/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/";

export function isAllowedOrigin(origin: string | null, appOrigin: string, previewOrigin: string): boolean {
  if (!origin) return false;
  return origin === previewOrigin || (!!appOrigin && origin === appOrigin) || origin === SHARED_PREVIEW_CDN_ORIGIN;
}

export function isAllowedRequestOrigin(
  origin: string | null,
  referer: string | null,
  appOrigin: string,
  previewOrigin: string,
): boolean {
  if (origin === SHARED_PREVIEW_CDN_ORIGIN) {
    return !!referer && referer.startsWith(origin + AUDITED_PREVIEW_PATH);
  }
  return isAllowedOrigin(origin, appOrigin, previewOrigin);
}

export function validSnapshot(data: unknown): data is Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  if (!d.id || typeof d.id !== "object" || Array.isArray(d.id)) return false;
  if (!d.pj || typeof d.pj !== "object" || Array.isArray(d.pj) || !Array.isArray(d.skpd)) return false;
  if (d.dataSkpd !== undefined && (!d.dataSkpd || typeof d.dataSkpd !== "object" || Array.isArray(d.dataSkpd))) return false;
  if (d.simda !== undefined && (!d.simda || typeof d.simda !== "object" || Array.isArray(d.simda) ||
      ((d.simda as Record<string, unknown>).rows !== undefined && !Array.isArray((d.simda as Record<string, unknown>).rows)))) return false;
  if (d.identitasBAR !== undefined) {
    if (!d.identitasBAR || typeof d.identitasBAR !== "object" || Array.isArray(d.identitasBAR)) return false;
    const identityMap = d.identitasBAR as Record<string, unknown>;
    const allowedRoles = new Set(["kepalaSkpd", "pengurusPengguna", "pengurusPengelola", "kepalaBkad"]);
    for (const [scopeKey, rawScope] of Object.entries(identityMap)) {
      if (!scopeKey || scopeKey.length > 250 || !rawScope || typeof rawScope !== "object" || Array.isArray(rawScope)) return false;
      for (const [role, rawValue] of Object.entries(rawScope as Record<string, unknown>)) {
        if (!allowedRoles.has(role) || !rawValue || typeof rawValue !== "object" || Array.isArray(rawValue)) return false;
        const value = rawValue as Record<string, unknown>;
        if (!["master", "khusus"].includes(String(value.sumber || ""))) return false;
        for (const field of ["nama", "nip", "gol", "jabatan"]) {
          if (value[field] !== undefined && (typeof value[field] !== "string" || (value[field] as string).length > 200)) return false;
        }
        if (Object.keys(value).some((key) => !["sumber", "nama", "nip", "gol", "jabatan"].includes(key))) return false;
      }
    }
  }
  const skpdRows = d.skpd as Array<Record<string, unknown>>;
  const scoped = d.dataSkpd as Record<string, unknown> | undefined;
  if (skpdRows.length && !scoped) return false;
  if (scoped && !skpdRows.every((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false;
    const entry = scoped[String(row.id)];
    return !!entry && typeof entry === "object" && !Array.isArray(entry);
  })) return false;

  const simdaObject = d.simda as Record<string, unknown> | undefined;
  const simdaRows = simdaObject && Array.isArray(simdaObject.rows)
    ? simdaObject.rows as Array<Record<string, unknown>>
    : [];
  if (simdaRows.length) {
    if (!skpdRows.length || simdaRows.length !== skpdRows.length) return false;
    const masterByCode = new Map<string, string>();
    for (const row of skpdRows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return false;
      masterByCode.set(String(row.kode ?? "").trim(), String(row.nama ?? "").trim());
    }
    const seenSimdaCodes = new Set<string>();
    for (const row of simdaRows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return false;
      const code = String(row.kode ?? "").trim();
      if (!code || seenSimdaCodes.has(code) || !masterByCode.has(code)) return false;
      if (String(row.nama_satker ?? "").trim() !== masterByCode.get(code)) return false;
      seenSimdaCodes.add(code);
    }
  }

  const ids = new Set<string>();
  const codes = new Set<string>();
  return (d.skpd as unknown[]).every((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false;
    const skpd = row as Record<string, unknown>;
    if (!["string", "number"].includes(typeof skpd.id) ||
        String(skpd.id ?? "").trim() === "" ||
        typeof skpd.nama !== "string" || !String(skpd.nama).trim()) return false;
    const id = String(skpd.id).trim();
    const code = String(skpd.kode ?? "").trim();
    if (!code || ids.has(id) || codes.has(code)) return false;
    ids.add(id);
    codes.add(code);
    return true;
  });
}

function stableJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableJsonValue);
  if (value && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) result[key] = stableJsonValue(source[key]);
    return result;
  }
  return value;
}
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(stableJsonValue(a)) === JSON.stringify(stableJsonValue(b));
}
function sameKeys(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ak = Object.keys(a).sort();
  const bk = Object.keys(b).sort();
  return sameJson(ak, bk);
}
// Operators may update operational mutations and the editable manager-balance fields,
// but cannot change master data, opening balances, SIMDA imports, official identities,
// or application-wide settings. The root legacy fields must remain aliases of the
// currently selected SKPD to prevent bypassing this per-SKPD rule.
export function operatorSnapshotAllowed(previous: unknown, next: Record<string, unknown>): boolean {
  if (!validSnapshot(previous)) return false;
  const oldData = previous as Record<string, unknown>;
  const oldId = oldData.id as Record<string, unknown>;
  const newId = next.id as Record<string, unknown>;
  const oldScoped = oldData.dataSkpd as Record<string, Record<string, unknown>> | undefined;
  const newScoped = next.dataSkpd as Record<string, Record<string, unknown>> | undefined;
  if (!oldScoped || !newScoped || !sameKeys(oldScoped, newScoped)) return false;
  if (!oldId || !newId || !sameKeys(oldId, newId)) return false;

  // Operator may maintain BAR number, date, and reporting period, but not
  // the SKPD selector's underlying master or the official institution label.
  const operatorEditableIdentity = new Set(["skpd", "no", "tgl", "per"]);
  for (const key of Object.keys(oldId)) {
    if (!operatorEditableIdentity.has(key) && !sameJson(oldId[key], newId[key])) return false;
  }
  const selectedId = String(newId.skpd ?? "");
  const selectedExists = (next.skpd as Array<Record<string, unknown>>)
    .some((row) => String(row.id) === selectedId);
  if (selectedId && !selectedExists) return false;
  if (!selectedId && (next.skpd as unknown[]).length > 0) return false;

  const allowedTop = new Set(["id", "dataSkpd", "awal", "peng", "ket", "mut", "cat", "identitasBAR"]);
  const oldTopKeys = Object.keys(oldData).filter((key) => key !== "identitasBAR").sort();
  const newTopKeys = Object.keys(next).filter((key) => key !== "identitasBAR").sort();
  if (!sameJson(oldTopKeys, newTopKeys)) return false;
  for (const key of Object.keys(oldData)) {
    if (key !== "identitasBAR" && !allowedTop.has(key) && !sameJson(oldData[key], next[key])) return false;
  }
  const oldIdentityMap = oldData.identitasBAR && typeof oldData.identitasBAR === "object" ? oldData.identitasBAR as Record<string, unknown> : {};
  const newIdentityMap = next.identitasBAR && typeof next.identitasBAR === "object" ? next.identitasBAR as Record<string, unknown> : {};
  const activePeriod = String(newId.per || "TAHUNAN") + (String(newId.tgl || "").slice(0, 4) ? " " + String(newId.tgl).slice(0, 4) : "");
  const activeIdentityKey = selectedId + "::" + activePeriod;
  const allIdentityKeys = new Set([...Object.keys(oldIdentityMap), ...Object.keys(newIdentityMap)]);
  for (const key of allIdentityKeys) if (key !== activeIdentityKey && !sameJson(oldIdentityMap[key], newIdentityMap[key])) return false;

  const oldActive = oldScoped[selectedId];
  const newActive = newScoped[selectedId];
  if (!oldActive || !newActive) return false;
  for (const key of ["awal", "peng", "ket", "mut", "cat"]) {
    if (!sameJson(next[key], newActive[key])) return false;
  }

  // A transfer is one source transaction plus exactly one generated paired row
  // in its destination SKPD. Operators may change that counterpart, but nothing
  // else in another SKPD's scoped data.
  const transferIds = new Set<string>();
  const collectTransferIds = (scope: Record<string, unknown>) => {
    const mutations = scope.mut && typeof scope.mut === "object"
      ? scope.mut as Record<string, unknown> : {};
    for (const rows of Object.values(mutations)) {
      if (!Array.isArray(rows)) return false;
      for (const row of rows as Array<Record<string, unknown>>) {
        if (row && typeof row === "object" &&
            (row as Record<string, unknown>).transferRole === "OUT" &&
            (row as Record<string, unknown>).transferId) {
          transferIds.add(String((row as Record<string, unknown>).transferId));
        }
      }
    }
    return true;
  };
  if (!collectTransferIds(oldActive) || !collectTransferIds(newActive)) return false;

  const masterIds = new Set((next.skpd as Array<Record<string, unknown>>).map((row) => String(row.id)));
  const expectedBySkpd: Record<string, Record<string, unknown>[]> = {};
  const seenTransferIds = new Set<string>();
  const activeMutations = newActive.mut as Record<string, unknown>;
  if (!activeMutations || typeof activeMutations !== "object" || Array.isArray(activeMutations)) return false;
  for (const [moduleKey, value] of Object.entries(activeMutations)) {
    if (!Array.isArray(value)) return false;
    for (const raw of value) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
      const tx = raw as Record<string, unknown>;
      if (tx.paired === true && tx.transferRole === "IN") continue;
      if (!tx.transferId) {
        if (tx.transferRole === "OUT" || tx.transferRole === "IN") return false;
        continue;
      }
      const txId = String(tx.transferId);
      const destinationId = String(tx.toSkpdId ?? "");
      if (seenTransferIds.has(txId) || tx.transferRole !== "OUT" ||
          !destinationId || destinationId === selectedId || !masterIds.has(destinationId) ||
          !(Number(tx.k) > 0) || Number(tx.t || 0) !== 0) return false;
      seenTransferIds.add(txId);
      const expected = {
        id: String(tx.id ?? "") + "-IN",
        transferId: txId,
        transferRole: "IN",
        fromSkpdId: selectedId,
        tgl: tx.tgl,
        dok: tx.dok,
        ur: tx.ur,
        jns: "Transfer Masuk (Mutasi Antar-SKPD)",
        t: Number(tx.k),
        k: 0,
        desimal: tx.desimal,
        nilRaw: tx.nilRaw,
        paired: true,
      };
      if (!expectedBySkpd[destinationId]) expectedBySkpd[destinationId] = [];
      expectedBySkpd[destinationId].push(expected);
    }
  }

  // Root legacy fields are aliases of the currently selected SKPD. Their values
  // are expected to change when the operator switches SKPD, and editable aliases
  // (peng/cat) may change when that SKPD's allowed data is updated. The checks
  // above and below validate them against the selected scope and protect every
  // non-selected scope, so comparing them to the previous root aliases is invalid.

  for (const sid of Object.keys(oldScoped)) {
    const before = oldScoped[sid];
    const after = newScoped[sid];
    if (!after || typeof after !== "object" || !sameKeys(before, after)) return false;
    if (sid === selectedId) {
      for (const key of Object.keys(before)) {
        if (!["mut", "peng", "cat"].includes(key) && !sameJson(before[key], after[key])) return false;
      }
      const beforeActiveMut = before.mut as Record<string, unknown>;
      const afterActiveMut = after.mut as Record<string, unknown>;
      if (!beforeActiveMut || !afterActiveMut || typeof beforeActiveMut !== "object" ||
          typeof afterActiveMut !== "object" || Array.isArray(beforeActiveMut) ||
          Array.isArray(afterActiveMut) || !sameKeys(beforeActiveMut, afterActiveMut)) return false;
      for (const moduleKey of Object.keys(beforeActiveMut)) {
        const beforeRows = beforeActiveMut[moduleKey];
        const afterRows = afterActiveMut[moduleKey];
        if (!Array.isArray(beforeRows) || !Array.isArray(afterRows)) return false;
        const beforeIncoming = beforeRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN"));
        const afterIncoming = afterRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN"));
        if (!sameJson(beforeIncoming, afterIncoming)) return false;
      }
      continue;
    }

    for (const key of Object.keys(before)) {
      if (key !== "mut") {
        // Operators cannot edit another SKPD's balances or notes.
        if (!sameJson(before[key], after[key])) return false;
        continue;
      }
      const beforeMut = before.mut as Record<string, unknown>;
      const afterMut = after.mut as Record<string, unknown>;
      if (!beforeMut || !afterMut || typeof beforeMut !== "object" ||
          typeof afterMut !== "object" || Array.isArray(beforeMut) || Array.isArray(afterMut) ||
          !sameKeys(beforeMut, afterMut)) return false;
      for (const moduleKey of Object.keys(beforeMut)) {
        const beforeRows = beforeMut[moduleKey];
        const afterRows = afterMut[moduleKey];
        if (!Array.isArray(beforeRows) || !Array.isArray(afterRows)) return false;
        const unchangedBefore = beforeRows.filter((row) =>
          !row || typeof row !== "object" ||
          !(((row as Record<string, unknown>).paired === true ||
             (row as Record<string, unknown>).transferRole === "IN") &&
            transferIds.has(String((row as Record<string, unknown>).transferId ?? ""))));
        const unchangedAfter = afterRows.filter((row) =>
          !row || typeof row !== "object" ||
          !(((row as Record<string, unknown>).paired === true ||
             (row as Record<string, unknown>).transferRole === "IN") &&
            transferIds.has(String((row as Record<string, unknown>).transferId ?? ""))));
        if (!sameJson(unchangedBefore, unchangedAfter)) return false;
        const actualPairs = afterRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN") &&
          transferIds.has(String((row as Record<string, unknown>).transferId ?? "")));
        const expectedPairs = (expectedBySkpd[sid] || []).filter((row) =>
          String(row.id).endsWith("-IN") && String(row.transferId) &&
          String((activeMutations[moduleKey] as Array<Record<string, unknown>>)
            .find((tx) => String(tx.transferId ?? "") === String(row.transferId))?.id ?? "") + "-IN" === String(row.id));
        const sortPairs = (rows: unknown[]) => rows.slice().sort((a, b) =>
          String((a as Record<string, unknown>).transferId).localeCompare(String((b as Record<string, unknown>).transferId)));
        if (!sameJson(sortPairs(actualPairs), sortPairs(expectedPairs))) return false;
      }
    }
  }
  return true;
}
