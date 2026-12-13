/**
 * E-REKON BMD — Google Apps Script backend foundation
 * Deploy as a web app owned by the administrator. Keep the Drive data folder private.
 * Frontend must call these functions with google.script.run (HtmlService origin).
 */

const CFG = Object.freeze({
  APP_NAME: 'E-REKON BMD',
  DB_PROPERTY: 'EREKON_DB_FILE_ID',
  SESSION_MINUTES: 30,
  PASSWORD_ITERATIONS: 120000,
  PASSWORD_MIN_LENGTH: 12,
  MAX_APPLICATION_DATA_CHARS: 8 * 1024 * 1024,
  READ_ONLY_MODULES: ['saldo_awal', 'saldo_simda', 'master_skpd', 'master_pejabat'],
  LOGIN_MAX_ATTEMPTS: 5,
  LOGIN_LOCK_MINUTES: 15,
  MUTATING_ACTIONS: ['create', 'update', 'delete', 'import', 'replace']
});

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(CFG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Run once manually from the Apps Script editor by the Drive owner.
 * This creates the first administrator. Never put the password in source code.
 */
function setupFirstAdminFromScriptProperties_() {
  const props = PropertiesService.getScriptProperties();
  const name = props.getProperty('INITIAL_ADMIN_NAME');
  const username = props.getProperty('INITIAL_ADMIN_USERNAME');
  const password = props.getProperty('INITIAL_ADMIN_PASSWORD');
  if (!name || !username || !password) {
    throw new Error('Isi INITIAL_ADMIN_NAME, INITIAL_ADMIN_USERNAME, dan INITIAL_ADMIN_PASSWORD di Script Properties terlebih dahulu.');
  }
  const result = initializeFirstAdmin_(name, username, password);
  props.deleteProperty('INITIAL_ADMIN_PASSWORD');
  return result;
}

function initializeFirstAdmin_(displayName, username, password) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (getDbFileId_()) throw new Error('Inisialisasi sudah dilakukan. Gunakan menu reset password untuk pemulihan.');
    validateIdentity_(displayName, username);
    validatePassword_(password);
    const salt = Utilities.getUuid() + Utilities.getUuid();
    const db = {
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      users: [],
      sessions: {},
      data: {},
      applicationData: null,
      applicationRevision: 0,
      audit: []
    };
    db.users.push({
      id: Utilities.getUuid(),
      name: String(displayName).trim(),
      username: normalizeUsername_(username),
      role: 'admin',
      active: true,
      passwordSalt: salt,
      passwordHash: passwordHash_(password, salt),
      mustChangePassword: false,
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    });
    const folder = DriveApp.createFolder('E-REKON BMD - DATA PRIVAT');
    const file = folder.createFile('e-rekon-bmd-data.json', JSON.stringify(db), MimeType.PLAIN_TEXT);
    PropertiesService.getScriptProperties().setProperty(CFG.DB_PROPERTY, file.getId());
    return { ok: true, message: 'Administrator awal berhasil dibuat. Simpan folder Drive ini tetap privat.' };
  } finally {
    lock.releaseLock();
  }
}

function apiLogin(username, password) {
  const rawUsername = String(username || '').trim();
  const rawPassword = typeof password === 'string' ? password : '';
  if (rawUsername.length > 40 || rawPassword.length > 256) {
    return { ok: false, message: 'Username atau password tidak sesuai.' };
  }
  const loginKey = 'LOGIN_' + sha256Hex_(normalizeUsername_(rawUsername)).slice(0, 32);
  const cache = CacheService.getScriptCache();
  const blockedUntil = Number(cache.get(loginKey + '_BLOCKED') || 0);
  if (blockedUntil > Date.now()) {
    return { ok: false, message: 'Terlalu banyak percobaan login. Coba kembali setelah 15 menit.' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const key = normalizeUsername_(rawUsername);
    const user = db.users.find(u => u.username === key);
    if (!user || !user.active || !constantTimeEqual_(user.passwordHash, passwordHash_(rawPassword, user.passwordSalt))) {
      audit_(db, null, 'login_failed', 'auth', 'Percobaan login gagal');
      writeDb_(db);
      const attempts = Number(cache.get(loginKey + '_ATTEMPTS') || 0) + 1;
      if (attempts >= CFG.LOGIN_MAX_ATTEMPTS) {
        cache.remove(loginKey + '_ATTEMPTS');
        cache.put(loginKey + '_BLOCKED', String(Date.now() + CFG.LOGIN_LOCK_MINUTES * 60000), CFG.LOGIN_LOCK_MINUTES * 60);
      } else {
        cache.put(loginKey + '_ATTEMPTS', String(attempts), CFG.LOGIN_LOCK_MINUTES * 60);
      }
      return { ok: false, message: 'Username atau password tidak sesuai.' };
    }
    cache.remove(loginKey + '_ATTEMPTS');
    cache.remove(loginKey + '_BLOCKED');

    // Allow the same account to remain signed in on multiple devices/tabs.
    const token = Utilities.getUuid() + Utilities.getUuid();
    const tokenHash = sha256Hex_(token);
    db.sessions[tokenHash] = {
      userId: user.id,
      tokenHash: tokenHash,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + CFG.SESSION_MINUTES * 60000
    };
    user.lastLoginAt = new Date().toISOString();
    audit_(db, user, 'login', 'auth', 'Login berhasil; sesi perangkat lain tetap aktif');
    writeDb_(db);
    return {
      ok: true,
      token: token,
      user: publicUser_(user),
      mustChangePassword: !!user.mustChangePassword,
      expiresInMinutes: CFG.SESSION_MINUTES
    };
  } finally {
    lock.releaseLock();
  }
}

function apiKeepAlive(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const user = requireSession_(db, token);
    writeDb_(db);
    return { ok: true, user: publicUser_(user) };
  } finally {
    lock.releaseLock();
  }
}

function apiLogout(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const sessionRecord = findSessionRecord_(db, token);
    if (sessionRecord) {
      delete db.sessions[sessionRecord.key];
      audit_(db, sessionRecord.user, 'logout', 'auth', 'Logout dari perangkat ini');
      writeDb_(db);
    }
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiChangeOwnPassword(token, oldPassword, newPassword) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const user = requireSession_(db, token, true);
    if (!constantTimeEqual_(user.passwordHash, passwordHash_(String(oldPassword || ''), user.passwordSalt))) {
      return { ok: false, message: 'Password lama tidak sesuai.' };
    }
    validatePassword_(newPassword);
    const salt = Utilities.getUuid() + Utilities.getUuid();
    user.passwordSalt = salt;
    user.passwordHash = passwordHash_(newPassword, salt);
    user.mustChangePassword = false;
    const sessionRecord = findSessionRecord_(db, token);
    if (!sessionRecord) throw new Error('Sesi tidak berlaku. Silakan login kembali.');
    sessionRecord.session.expiresAt = Date.now() + CFG.SESSION_MINUTES * 60000;
    audit_(db, user, 'password_changed', 'account', 'Pengguna mengganti password sendiri');
    writeDb_(db);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminCreateOperator(token, displayName, username, temporaryPassword) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const admin = requireAdmin_(db, token);
    validateIdentity_(displayName, username);
    validatePassword_(temporaryPassword);
    const key = normalizeUsername_(username);
    if (db.users.some(u => u.username === key)) throw new Error('Username sudah digunakan.');
    const salt = Utilities.getUuid() + Utilities.getUuid();
    const user = {
      id: Utilities.getUuid(),
      name: String(displayName).trim(),
      username: key,
      role: 'operator',
      active: true,
      passwordSalt: salt,
      passwordHash: passwordHash_(temporaryPassword, salt),
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    };
    db.users.push(user);
    audit_(db, admin, 'user_created', 'users', 'Membuat akun operator: ' + key);
    writeDb_(db);
    return { ok: true, user: publicUser_(user) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminResetOperatorPassword(token, userId, temporaryPassword) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const admin = requireAdmin_(db, token);
    validatePassword_(temporaryPassword);
    const user = db.users.find(u => u.id === userId && u.role === 'operator');
    if (!user) throw new Error('Akun operator tidak ditemukan.');
    const salt = Utilities.getUuid() + Utilities.getUuid();
    user.passwordSalt = salt;
    user.passwordHash = passwordHash_(temporaryPassword, salt);
    user.mustChangePassword = true;
    revokeUserSessions_(db, user.id);
    audit_(db, admin, 'password_reset', 'users', 'Reset password operator: ' + user.username);
    writeDb_(db);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSetOperatorActive(token, userId, active) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const admin = requireAdmin_(db, token);
    const user = db.users.find(u => u.id === userId && u.role === 'operator');
    if (!user) throw new Error('Akun operator tidak ditemukan.');
    user.active = active === true;
    if (!user.active) revokeUserSessions_(db, user.id); // revoke every device session
    audit_(db, admin, user.active ? 'user_activated' : 'user_deactivated', 'users', user.username);
    writeDb_(db);
    return { ok: true, user: publicUser_(user) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminListUsers(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    requireAdmin_(db, token);
    writeDb_(db);
    return db.users.map(publicUser_);
  } finally {
    lock.releaseLock();
  }
}

function apiGetAuditLog(token, limit) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    requireAdmin_(db, token);
    writeDb_(db);
    const n = Math.max(1, Math.min(Number(limit) || 200, 1000));
    return db.audit.slice(-n).reverse();
  } finally {
    lock.releaseLock();
  }
}

function apiRecordPrint(token, reportName) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const user = requireSession_(db, token);
    audit_(db, user, 'print', 'reports', 'Mencetak: ' + String(reportName || 'Laporan').slice(0, 150));
    writeDb_(db);
    return { ok: true, printedBy: user.name };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Generic protected data access for the later frontend integration.
 * All writes are checked on the server; hiding buttons is not authorization.
 */
function apiReadModule(token, moduleKey) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    requireSession_(db, token);
    validateModuleKey_(moduleKey);
    writeDb_(db); // persist sliding session expiry
    if (!Object.prototype.hasOwnProperty.call(db.data, moduleKey)) return null;
    return db.data[moduleKey];
  } finally {
    lock.releaseLock();
  }
}

function apiWriteModule(token, moduleKey, action, value) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const user = requireAdmin_(db, token);
    validateModuleKey_(moduleKey);
    const mutating = CFG.MUTATING_ACTIONS.indexOf(String(action)) !== -1;
    if (!mutating) throw new Error('Jenis tindakan tidak dikenal.');
    // Generic module writes are reserved for administrators. Operator writes use
    // apiSaveApplicationData(), which preserves protected fields server-side.
    let serializedValue;
    try { serializedValue = JSON.stringify(value); } catch (e) { throw new Error('Data modul tidak valid.'); }
    if (serializedValue.length > CFG.MAX_APPLICATION_DATA_CHARS) throw new Error('Ukuran data modul melebihi batas 8 MB.');
    db.data[moduleKey] = JSON.parse(serializedValue);
    audit_(db, user, action, moduleKey, 'Data disimpan');
    writeDb_(db);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Read and save the complete application data object.
 * The client must load this snapshot after authentication and save through this API.
 * Operator writes preserve the four administrator-only data groups on the server.
 */
function apiLoadApplicationData(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    requireSession_(db, token);
    // Loading is read-only: do not rewrite the Drive database just to display it.
    return { data: db.applicationData || null, revision: Number(db.applicationRevision) || 0 };
  } finally {
    lock.releaseLock();
  }
}

function apiMigrateLocalData(token, legacyData) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const admin = requireAdmin_(db, token);
    if (db.applicationData !== null && db.applicationData !== undefined) {
      throw new Error('Google Drive sudah memiliki data aplikasi. Migrasi awal ditolak agar data tidak tertimpa.');
    }
    if (!legacyData || typeof legacyData !== 'object' || Array.isArray(legacyData) ||
        !legacyData.id || typeof legacyData.id !== 'object' ||
        !legacyData.pj || typeof legacyData.pj !== 'object' ||
        !Array.isArray(legacyData.skpd)) {
      throw new Error('Struktur data lokal tidak valid. Tidak ada data yang dipindahkan.');
    }
    const snapshot = JSON.parse(JSON.stringify(legacyData));
    const serialized = JSON.stringify(snapshot);
    if (serialized.length > 8 * 1024 * 1024) {
      throw new Error('Data lokal melebihi batas migrasi 8 MB. Hubungi administrator aplikasi.');
    }
    db.applicationData = snapshot;
    db.applicationRevision = (Number(db.applicationRevision) || 0) + 1;
    audit_(db, admin, 'data_migration', 'application', 'Migrasi awal data browser ke Google Drive; ukuran ' + serialized.length + ' karakter');
    writeDb_(db);
    return { ok: true, migratedAt: new Date().toISOString(), size: serialized.length };
  } finally {
    lock.releaseLock();
  }
}

function apiSaveApplicationData(token, nextData, expectedRevision) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const db = readDb_();
    const user = requireSession_(db, token);
    if (!nextData || typeof nextData !== 'object' || Array.isArray(nextData)) {
      throw new Error('Format data aplikasi tidak valid.');
    }
    if (!nextData.id || typeof nextData.id !== 'object' || Array.isArray(nextData.id) ||
        !nextData.pj || typeof nextData.pj !== 'object' || Array.isArray(nextData.pj) ||
        !Array.isArray(nextData.skpd)) {
      throw new Error('Struktur data aplikasi tidak lengkap atau tidak valid.');
    }
    if (nextData.skpd.some(function(row) {
      return !row || typeof row !== 'object' || Array.isArray(row) ||
        (typeof row.id !== 'string' && typeof row.id !== 'number') ||
        !String(row.id).trim() || typeof row.nama !== 'string';
    })) {
      throw new Error('Daftar Master SKPD tidak valid. Data tidak disimpan.');
    }
    if (nextData.simda !== undefined &&
        (!nextData.simda || typeof nextData.simda !== 'object' || Array.isArray(nextData.simda) ||
         (nextData.simda.rows !== undefined && !Array.isArray(nextData.simda.rows)))) {
      throw new Error('Struktur Saldo Akhir SIMDA tidak valid. Data tidak disimpan.');
    }
    if (nextData.dataSkpd !== undefined &&
        (!nextData.dataSkpd || typeof nextData.dataSkpd !== 'object' || Array.isArray(nextData.dataSkpd))) {
      throw new Error('Struktur data per SKPD tidak valid. Data tidak disimpan.');
    }

    let serialized;
    try {
      serialized = JSON.stringify(nextData);
    } catch (e) {
      throw new Error('Data aplikasi tidak dapat diserialisasi.');
    }
    if (serialized.length > CFG.MAX_APPLICATION_DATA_CHARS) {
      throw new Error('Ukuran data aplikasi melebihi batas 8 MB. Data tidak disimpan.');
    }

    const current = db.applicationData || {};
    // Safety interlock: a blank browser snapshot must never erase an existing Master SKPD or SIMDA import.
    if (Array.isArray(current.skpd) && current.skpd.length > 0 && nextData.skpd.length === 0) {
      throw new Error('Penyimpanan ditolak: data Master SKPD di server tidak boleh ditimpa dengan daftar kosong.');
    }
    if (current.simda && Array.isArray(current.simda.rows) && current.simda.rows.length > 0 &&
        (!nextData.simda || !Array.isArray(nextData.simda.rows) || nextData.simda.rows.length === 0)) {
      throw new Error('Penyimpanan ditolak: data Saldo Akhir SIMDA di server tidak boleh ditimpa dengan data kosong.');
    }

    const currentRevision = Number(db.applicationRevision) || 0;
    if (Number(expectedRevision) !== currentRevision) {
      throw new Error('Data aplikasi telah diperbarui oleh pengguna lain. Muat ulang aplikasi sebelum menyimpan perubahan berikutnya agar data tidak saling menimpa.');
    }
    const safe = JSON.parse(serialized);

    if (user.role !== 'admin') {
      // These fields are authoritative on the server and cannot be overwritten by operators.
      ['skpd', 'pj', 'simda', 'awal'].forEach(function(key) {
        if (Object.prototype.hasOwnProperty.call(current, key)) safe[key] = current[key];
        else delete safe[key];
      });
      safe.dataSkpd = safe.dataSkpd && typeof safe.dataSkpd === 'object' ? safe.dataSkpd : {};
      const oldPerSkpd = current.dataSkpd && typeof current.dataSkpd === 'object' ? current.dataSkpd : {};
      Object.keys(safe.dataSkpd).forEach(function(id) {
        if (!safe.dataSkpd[id] || typeof safe.dataSkpd[id] !== 'object' || Array.isArray(safe.dataSkpd[id])) safe.dataSkpd[id] = {};
        if (oldPerSkpd[id] && Object.prototype.hasOwnProperty.call(oldPerSkpd[id], 'awal')) {
          safe.dataSkpd[id].awal = oldPerSkpd[id].awal;
        } else {
          delete safe.dataSkpd[id].awal;
        }
      });
      Object.keys(oldPerSkpd).forEach(function(id) {
        if (!Object.prototype.hasOwnProperty.call(safe.dataSkpd, id)) safe.dataSkpd[id] = { awal: oldPerSkpd[id].awal };
      });
      audit_(db, user, 'application_save', 'application', 'Simpan data; kelompok yang dibatasi dipertahankan dari server');
    } else {
      audit_(db, user, 'application_save', 'application', 'Administrator menyimpan data aplikasi');
    }

    db.applicationData = safe;
    db.applicationRevision = currentRevision + 1;
    writeDb_(db);
    return { ok: true, revision: db.applicationRevision, savedAt: new Date().toISOString() };
  } finally {
    lock.releaseLock();
  }
}

function validateModuleKey_(moduleKey) {
  const key = String(moduleKey || '');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(key)) throw new Error('Identitas modul tidak valid.');
  return key;
}

function requireAdmin_(db, token) {
  const user = requireSession_(db, token);
  if (user.role !== 'admin') throw new Error('Akses khusus administrator.');
  return user;
}

function findSessionRecord_(db, token) {
  if (!token) return null;
  const hash = sha256Hex_(String(token));
  const sessions = db.sessions || {};
  for (const key in sessions) {
    if (!Object.prototype.hasOwnProperty.call(sessions, key)) continue;
    const session = sessions[key];
    if (!session || !session.tokenHash || !constantTimeEqual_(session.tokenHash, hash)) continue;
    // Support legacy sessions keyed by user ID and new sessions keyed by token hash.
    const userId = session.userId || key;
    const user = db.users.find(u => u.id === userId);
    if (user) return { key: key, session: session, user: user };
  }
  return null;
}

function findSessionUser_(db, token) {
  const record = findSessionRecord_(db, token);
  return record && record.session.expiresAt >= Date.now() && record.user.active ? record.user : null;
}

function revokeUserSessions_(db, userId) {
  const sessions = db.sessions || {};
  Object.keys(sessions).forEach(function(key) {
    const session = sessions[key];
    if (key === userId || (session && session.userId === userId)) delete sessions[key];
  });
}

function requireSession_(db, token, allowPasswordChange) {
  const record = findSessionRecord_(db, token);
  const user = record && record.user;
  if (!user || !user.active) throw new Error('Sesi tidak berlaku. Silakan login kembali.');
  if (user.mustChangePassword && allowPasswordChange !== true) {
    throw new Error('Password sementara wajib diganti sebelum menggunakan aplikasi.');
  }
  if (!record.session || record.session.expiresAt < Date.now()) {
    delete db.sessions[record.key];
    throw new Error('Sesi berakhir. Silakan login kembali.');
  }
  // Sliding timeout is tracked independently for each device/session.
  record.session.expiresAt = Date.now() + CFG.SESSION_MINUTES * 60000;
  return user;
}

function readDb_() {
  const id = getDbFileId_();
  if (!id) throw new Error('Backend belum diinisialisasi. Jalankan initializeFirstAdmin terlebih dahulu.');
  const file = DriveApp.getFileById(id);
  return JSON.parse(file.getBlob().getDataAsString('UTF-8'));
}

function writeDb_(db) {
  const id = getDbFileId_();
  if (!id) throw new Error('File basis data tidak ditemukan.');
  const file = DriveApp.getFileById(id);
  backupDbIfNeeded_(file);
  file.setContent(JSON.stringify(db));
}

function backupDbIfNeeded_(file) {
  const props = PropertiesService.getScriptProperties();
  const timeZone = Session.getScriptTimeZone() || 'Asia/Jakarta';
  const today = Utilities.formatDate(new Date(), timeZone, 'yyyyMMdd');
  const backupDateKey = 'EREKON_DB_BACKUP_DATE';
  if (props.getProperty(backupDateKey) === today) return;

  const parents = file.getParents();
  const folder = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  file.makeCopy('e-rekon-bmd-data-backup-' + today, folder);

  // Keep the most recent 30 daily backups in the private data folder.
  const cutoff = Utilities.formatDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), timeZone, 'yyyyMMdd');
  const files = folder.getFiles();
  while (files.hasNext()) {
    const backup = files.next();
    const match = backup.getName().match(/^e-rekon-bmd-data-backup-(\d{8})$/);
    if (match && match[1] < cutoff) backup.setTrashed(true);
  }
  props.setProperty(backupDateKey, today);
}

function getDbFileId_() {
  return PropertiesService.getScriptProperties().getProperty(CFG.DB_PROPERTY);
}

function audit_(db, user, action, moduleKey, detail) {
  db.audit.push({
    at: new Date().toISOString(),
    userId: user ? user.id : null,
    name: user ? user.name : 'Tidak dikenal',
    username: user ? user.username : null,
    action: action,
    module: moduleKey,
    detail: String(detail || '').slice(0, 500)
  });
  if (db.audit.length > 10000) db.audit = db.audit.slice(-10000);
}

function publicUser_(u) {
  return {
    id: u.id, name: u.name, username: u.username, role: u.role,
    active: u.active, mustChangePassword: !!u.mustChangePassword,
    createdAt: u.createdAt, lastLoginAt: u.lastLoginAt
  };
}

function validateIdentity_(name, username) {
  if (!String(name || '').trim() || String(name).trim().length > 100) throw new Error('Nama pengguna wajib diisi (maksimal 100 karakter).');
  if (!/^[a-zA-Z0-9._-]{4,40}$/.test(String(username || '').trim())) throw new Error('Username harus 4–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.');
}

function validatePassword_(password) {
  if (typeof password !== 'string' || password.length < CFG.PASSWORD_MIN_LENGTH || password.length > 256) {
    throw new Error('Password minimal ' + CFG.PASSWORD_MIN_LENGTH + ' karakter.');
  }
}

function normalizeUsername_(username) {
  return String(username || '').trim().toLowerCase();
}

/** PBKDF2-HMAC-SHA256. Iteration count must be benchmarked in the target Apps Script project. */
function passwordHash_(password, salt) {
  const key = Utilities.newBlob(String(password), 'text/plain').getBytes();
  const saltBytes = Utilities.newBlob(String(salt), 'text/plain').getBytes();
  const block = saltBytes.concat([0, 0, 0, 1]);
  let u = Utilities.computeHmacSha256Signature(block, key);
  const out = u.slice();
  for (let i = 1; i < CFG.PASSWORD_ITERATIONS; i++) {
    u = Utilities.computeHmacSha256Signature(u, key);
    for (let j = 0; j < out.length; j++) out[j] = out[j] ^ u[j];
  }
  return out.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function sha256Hex_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8)
    .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function constantTimeEqual_(a, b) {
  a = String(a || '');
  b = String(b || '');
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Public menu entry point for first administrator initialization. */
function setupFirstAdmin() {
  return setupFirstAdminFromScriptProperties_();
}
