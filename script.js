var LOGO_SPN = './assets/logo-spn.png';
var sbImg = document.getElementById('sbLogo');
if (sbImg) { sbImg.src = LOGO_SPN; sbImg.style.display = 'block'; }
var DEF = {
  id: { skpd:"", no:"", tgl:"2026-12-31", per:"SEMESTER II", tmp:"Badan Keuangan dan Aset Kota Sungai Penuh" },
  pj: { inst:"BADAN KEUANGAN DAN ASET DAERAH", alm:"Jalan Gajah Mada Desa Aur Duri Kec. Pondok Tinggi Kota Sungai Penuh Provinsi Jambi 37114", kaNama:"", kaGol:"", kaNip:"", kbNama:"", kbNip:"", kbGol:"" },
  skpd: [],
  awal: { persediaan:0, kib_a:0, kib_b:0, kib_c:0, kib_d:0, kib_e:0, kib_f:0, aset_rb:0, aset_tb:0, aset_mp:0, akum_amortisasi_atb:0, akum_penyusutan_aset_lainnya:0, sewa:0, pinjam_pakai:0, pdam:0, keterangan:"" },
  peng: { persediaan:0, kib_a:0, kib_b:0, kib_c:0, kib_d:0, kib_e:0, kib_f:0, aset_rb:0, aset_tb:0, aset_mp:0, akum_amortisasi_atb:0, akum_penyusutan_aset_lainnya:0 },
  ket: { persediaan:"", kib_a:"", kib_b:"", kib_c:"", kib_d:"", kib_e:"", kib_f:"", aset_rb:"", aset_tb:"", aset_mp:"" },
  mut: { persediaan:[], kib_a:[], kib_b:[], kib_c:[], kib_d:[], kib_e:[], kib_f:[], aset_rb:[], aset_tb:[], aset_mp:[] },
  cat: { persediaan:"", kib_a:"", kib_b:"", kib_c:"", kib_d:"", kib_e:"", kib_f:"", aset_rb:"", aset_tb:"", aset_mp:"" }
};

function validasiStrukturDb(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (!data.id || typeof data.id !== 'object' || Array.isArray(data.id)) return false;
  if (!data.pj || typeof data.pj !== 'object' || Array.isArray(data.pj)) return false;
  if (!Array.isArray(data.skpd)) return false;

  if (data.skpd.some(function(s) {
    return !s || typeof s !== 'object' || Array.isArray(s) ||
      (typeof s.id !== 'string' && typeof s.id !== 'number') ||
      !String(s.id).trim() || typeof s.nama !== 'string';
  })) return false;

  if (data.dataSkpd !== undefined) {
    if (!data.dataSkpd || typeof data.dataSkpd !== 'object' || Array.isArray(data.dataSkpd)) return false;
    var kunciData = ['awal','peng','ket','mut','cat'];
    for (var id in data.dataSkpd) {
      if (!Object.prototype.hasOwnProperty.call(data.dataSkpd, id)) continue;
      var d = data.dataSkpd[id];
      if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
      for (var i = 0; i < kunciData.length; i++) {
        var k = kunciData[i];
        if (d[k] !== undefined && (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k]))) return false;
      }
      if (d.mut) {
        for (var mk in d.mut) {
          if (Object.prototype.hasOwnProperty.call(d.mut, mk) && !Array.isArray(d.mut[mk])) return false;
        }
      }
    }
  }

  if (data.simda !== undefined &&
      (!data.simda || typeof data.simda !== 'object' || Array.isArray(data.simda) ||
       (data.simda.rows !== undefined && !Array.isArray(data.simda.rows)))) return false;

  for (var j = 0; j < 5; j++) {
    var kunciRoot = ['awal','peng','ket','mut','cat'][j];
    if (data[kunciRoot] !== undefined &&
        (!data[kunciRoot] || typeof data[kunciRoot] !== 'object' || Array.isArray(data[kunciRoot]))) return false;
  }
  if (data.mut) {
    for (var rk in data.mut) {
      if (Object.prototype.hasOwnProperty.call(data.mut, rk) && !Array.isArray(data.mut[rk])) return false;
    }
  }
  return true;
}

var db;
var peringatanDataLokal = '';
var dataLokalMentah = null;
try {
  // Authenticated Supabase data is authoritative; never fall back to an unrelated browser copy.
  var dataServer = window.EREKON_INITIAL_DATA;
  if (dataServer !== null && dataServer !== undefined) {
    if (!validasiStrukturDb(dataServer)) throw new Error('Struktur data aplikasi dari server tidak valid.');
    db = JSON.parse(JSON.stringify(dataServer));
  } else if (window.EREKON_SUPABASE_MODE) {
    db = JSON.parse(JSON.stringify(DEF));
  } else {
    dataLokalMentah = localStorage.getItem('spn_bmd_v2');
    if (dataLokalMentah) {
      var dataLokal = JSON.parse(dataLokalMentah);
      if (!validasiStrukturDb(dataLokal)) throw new Error('Struktur data tidak sesuai.');
      db = dataLokal;
    } else {
      db = JSON.parse(JSON.stringify(DEF));
    }
  }
} catch (err) {
  if (dataLokalMentah) {
    try { localStorage.setItem('spn_bmd_v2_corrupt_backup', dataLokalMentah); } catch (e) {}
  }
  // Do not silently initialize an authenticated session with blank data after a server-data error.
  if (window.EREKON_INITIAL_DATA !== null && window.EREKON_INITIAL_DATA !== undefined) {
    throw err;
  }
  db = JSON.parse(JSON.stringify(DEF));
  peringatanDataLokal = 'Data tersimpan di browser tidak dapat dibaca atau strukturnya tidak sesuai. Aplikasi dibuka dengan data kosong. Salinan data bermasalah dipertahankan bila browser mengizinkan. Jangan simpan data baru sebelum memeriksa atau memulihkan backup.';
}

// Tidak ada penghapusan otomatis berdasarkan nama SKPD; Master SKPD berasal dari data administrator.
// DATA SALDO AKHIR SIMDA - DISIMPAN GLOBAL, TIDAK TERIKAT SKPD
db.simda = db.simda || {
  rows: [],
  fileName: '',
  importedAt: null
};

if (!Array.isArray(db.simda.rows)) {
  db.simda.rows = [];
}
// Penyimpanan lokal dipisahkan per-SKPD. Data lama dimigrasikan ke SKPD yang sedang aktif.
function blankDataSkpd() {
  return { awal:JSON.parse(JSON.stringify(DEF.awal)), peng:JSON.parse(JSON.stringify(DEF.peng)), ket:JSON.parse(JSON.stringify(DEF.ket)), mut:JSON.parse(JSON.stringify(DEF.mut)), cat:JSON.parse(JSON.stringify(DEF.cat)) };
}
function ensureSkpdData(id) {
  var base = blankDataSkpd();
  var current = db.dataSkpd[id];
  if (!current || typeof current !== 'object' || Array.isArray(current)) {
    db.dataSkpd[id] = base;
    return db.dataSkpd[id];
  }
  ['awal','peng','ket','mut','cat'].forEach(function(key) {
    if (!current[key] || typeof current[key] !== 'object' || Array.isArray(current[key])) {
      current[key] = base[key];
      return;
    }
    Object.keys(base[key]).forEach(function(field) {
      if (key === 'mut') {
        if (!Array.isArray(current[key][field])) current[key][field] = [];
      } else if (!Object.prototype.hasOwnProperty.call(current[key], field)) {
        current[key][field] = base[key][field];
      }
    });
  });
  return current;
}
function attachScopeGetters() {
  db.dataSkpd = db.dataSkpd || {};
  (db.skpd || DEF.skpd).forEach(function(s) { if (!db.dataSkpd[s.id]) db.dataSkpd[s.id] = blankDataSkpd(); });
  var activeId = db.id && db.id.skpd;
  var activeExists = activeId !== undefined && activeId !== null &&
    String(activeId).trim() !== '' &&
    (db.skpd || []).some(function(sk) { return String(sk.id) === String(activeId); });
  if (!activeExists) {
    activeId = db.skpd && db.skpd[0] ? db.skpd[0].id : '';
    if (db.id) db.id.skpd = activeId;
  }
  if (activeId !== undefined && activeId !== null && String(activeId).trim() !== '' && db.awal && db.mut && !db._migratedPerSkpd) {
    db.dataSkpd[activeId] = { awal:db.awal, peng:db.peng || blankDataSkpd().peng, ket:db.ket || blankDataSkpd().ket, mut:db.mut, cat:db.cat || blankDataSkpd().cat };
    db._migratedPerSkpd = true;
  }
  ['awal','peng','ket','mut','cat'].forEach(function(key) {
    Object.defineProperty(db, key, { configurable:true, enumerable:true,
      get:function(){ return ensureSkpdData(db.id.skpd)[key]; },
      set:function(value){ ensureSkpdData(db.id.skpd)[key] = value; }
    });
  });
}
attachScopeGetters();
db.identitasBAR = db.identitasBAR && typeof db.identitasBAR === 'object' && !Array.isArray(db.identitasBAR) ? db.identitasBAR : {};
var view = 'dashboard';
var dashboardAssetMode = 'tetap';

var AKUN = [
  { k:'persediaan', kd:'1.1.7', nm:'Persediaan', gol:'ASET LANCAR' },
  { k:'kib_a', kd:'1.3.1', nm:'Tanah', gol:'ASET TETAP' },
  { k:'kib_b', kd:'1.3.2', nm:'Peralatan dan Mesin', gol:'ASET TETAP' },
  { k:'kib_c', kd:'1.3.3', nm:'Gedung dan Bangunan', gol:'ASET TETAP' },
  { k:'kib_d', kd:'1.3.4', nm:'Jalan, Irigasi dan Jaringan', gol:'ASET TETAP' },
  { k:'kib_e', kd:'1.3.5', nm:'Aset Tetap Lainnya', gol:'ASET TETAP' },
  { k:'kib_f', kd:'1.3.6', nm:'Konstruksi Dalam Pengerjaan', gol:'ASET TETAP' },
  { k:'aset_mp', kd:'1.5.2', nm:'Aset Dimanfaatkan Pihak Lain', gol:'ASET LAINNYA' },
  { k:'aset_tb', kd:'1.5.3', nm:'Aset Tidak Berwujud', gol:'ASET LAINNYA' },
  { k:'aset_rb', kd:'1.5.4', nm:'Aset Lain-lain (Rusak Berat)', gol:'ASET LAINNYA' }
];
var JNS = {
  persediaan: [
    { l:'Pengadaan / Pembelian Persediaan', a:'t' }, { l:'Hibah Masuk Persediaan', a:'t' },
    { l:'Pemakaian / Penyaluran Persediaan', a:'k' }, { l:'Penghapusan / Rusak', a:'k' }
  ],
    tetap: [
    { l:'Pengadaan Baru (Belanja Modal)', a:'t' },
    { l:'Pengadaan Baru (Belanja Modal JKN)', a:'t' },
    { l:'Pengadaan Baru (Belanja Modal BOS)', a:'t' },
    { l:'Pengadaan Baru (Belanja Modal BLUD)', a:'t' },
    { l:'Hibah Masuk', a:'t' },
    { l:'Kapitalisasi / Koreksi Tambah', a:'t' },
    { l:'Penghapusan / Pemindahtanganan', a:'k' },
    { l:'Transfer Keluar (Mutasi Antar-SKPD)', a:'k' },
    { l:'Reklasifikasi Kurang ke Aset Rusak Berat', a:'k', to:'aset_rb' },
    { l:'Reklasifikasi Kurang ke Aset Tidak Berwujud', a:'k', to:'aset_tb', internalReclass:true },
    { l:'Reklasifikasi Kurang ke Konstruksi Dalam Pengerjaan', a:'k', to:'kib_f', internalReclass:true },
    { l:'Reklasifikasi Kurang ke Aset A sampai F', a:'k', dynamicTarget:true, internalReclass:true },
    { l:'Reklasifikasi Kurang - Pinjam Pakai', a:'k', to:'aset_mp' },
    { l:'Reklasifikasi Kurang - Sewa', a:'k', to:'aset_mp' },
    { l:'Reklasifikasi Kurang - PDAM', a:'k', to:'aset_mp' },
    { l:'Koreksi Kurang', a:'k' }
  ],
  lain: [
    { l:'Penambahan / Perolehan Baru', a:'t' },
    { l:'Koreksi Tambah', a:'t' },
    { l:'Penghapusan (SK Kepala Daerah)', a:'k' },
    { l:'Reklasifikasi Kembali ke Tanah', a:'k', to:'kib_a' },
    { l:'Reklasifikasi Kembali ke Peralatan & Mesin (KIB B)', a:'k', to:'kib_b' },
    { l:'Reklasifikasi Kembali ke Gedung & Bangunan (KIB C)', a:'k', to:'kib_c' },
    { l:'Reklasifikasi Kembali ke Jalan, Irigasi & Jaringan (KIB D)', a:'k', to:'kib_d' },
    { l:'Reklasifikasi Kembali ke Aset Tetap Lainnya', a:'k', to:'kib_e' },
    { l:'Reklasifikasi Kembali ke KDP (KIB F)', a:'k', to:'kib_f' },
    { l:'Koreksi Kurang', a:'k' }
  ]

};
var KIB_TARGETS = [
  {k:'kib_a', n:'KIB A - Tanah'}, {k:'kib_b', n:'KIB B - Peralatan dan Mesin'},
  {k:'kib_c', n:'KIB C - Gedung dan Bangunan'}, {k:'kib_d', n:'KIB D - Jalan, Irigasi dan Jaringan'},
  {k:'kib_e', n:'KIB E - Aset Tetap Lainnya'}, {k:'kib_f', n:'KIB F - Konstruksi Dalam Pengerjaan'}
];
var JNS_KEMBALI_MP = [
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[0].n,a:'k',to:'kib_a',asal:'pinjam'},
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[1].n,a:'k',to:'kib_b',asal:'pinjam'},
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[2].n,a:'k',to:'kib_c',asal:'pinjam'},
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[3].n,a:'k',to:'kib_d',asal:'pinjam'},
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[4].n,a:'k',to:'kib_e',asal:'pinjam'},
  {l:'Pengembalian dari Pinjam Pakai ke '+KIB_TARGETS[5].n,a:'k',to:'kib_f',asal:'pinjam'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[0].n,a:'k',to:'kib_a',asal:'sewa'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[1].n,a:'k',to:'kib_b',asal:'sewa'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[2].n,a:'k',to:'kib_c',asal:'sewa'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[3].n,a:'k',to:'kib_d',asal:'sewa'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[4].n,a:'k',to:'kib_e',asal:'sewa'},
  {l:'Pengembalian dari Sewa ke '+KIB_TARGETS[5].n,a:'k',to:'kib_f',asal:'sewa'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[0].n,a:'k',to:'kib_a',asal:'pdam'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[1].n,a:'k',to:'kib_b',asal:'pdam'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[2].n,a:'k',to:'kib_c',asal:'pdam'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[3].n,a:'k',to:'kib_d',asal:'pdam'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[4].n,a:'k',to:'kib_e',asal:'pdam'},
  {l:'Pengembalian dari PDAM ke '+KIB_TARGETS[5].n,a:'k',to:'kib_f',asal:'pdam'}
];
var JNS_PEMULIHAN_RB = KIB_TARGETS.map(function(t){return {l:'Pemulihan dari Rusak Berat ke '+t.n,a:'k',to:t.k,asal:'rusak'};});
JNS_PEMULIHAN_RB.push({l:'Penghapusan / Pemindahtanganan',a:'k'});

var masterBarangCache = {};
var MASTER_KIB_FILES = {kib_a:'kib%20a.csv',kib_b:'kib%20b.csv',kib_c:'kib%20c.csv',kib_d:'kib%20d.csv',kib_e:'kib%20e.csv',kib_f:'kib%20f.csv',aset_tb:'aset%20lainya.csv'};
function parseMasterBarangCsv(textCsv) {
  function parseLine(line) {
    var out=[], value='', quoted=false;
    for(var i=0;i<line.length;i++){
      var ch=line[i];
      if(ch==='"'&&quoted&&line[i+1]==='"'){value+='"';i++;}
      else if(ch==='"')quoted=!quoted;
      else if(ch===','&&!quoted){out.push(value);value='';}
      else value+=ch;
    }
    out.push(value);return out;
  }
  var lines=String(textCsv||'').replace(/^\uFEFF/,'').split(/\r?\n/), level4={};
  lines.slice(1).forEach(function(line){
    if(!line.trim())return;
    var row=parseLine(line),kode=String(row[0]||'').trim(),l4=String(row[2]||'').trim(),l5=String(row[3]||'').trim();
    if(l4)level4[kode]=l4;
  });
  var items=[];
  lines.slice(1).forEach(function(line){
    if(!line.trim())return;
    var row=parseLine(line),kode=String(row[0]||'').trim(),l5=String(row[3]||'').trim();
    if(!l5)return;
    var parent=kode.split('.').slice(0,-1).join('.'),l4=level4[parent]||'';
    items.push({kode:kode,level4:l4,level5:l5,nama:(l4?l4+' — ':'')+l5});
  });
  return items;
}
function getMasterBarang(kibKey, callback) {
  if(masterBarangCache[kibKey]){callback(masterBarangCache[kibKey]);return;}
  var file=MASTER_KIB_FILES[kibKey];if(!file){callback([]);return;}
  fetch('./data/master-kode-barang/'+file).then(function(response){
    if(!response.ok)throw new Error('Master barang tidak dapat dimuat.');
    return response.text();
  }).then(function(csv){
    masterBarangCache[kibKey]=parseMasterBarangCsv(csv);callback(masterBarangCache[kibKey]);
  }).catch(function(){callback([]);});
}
function aktifkanAutocompleteMasterBarang(input,kibKey) {
  if(!input)return;
  input.dataset.masterKib=kibKey||'';
  if(input.dataset.masterBound==='1')return;
  input.dataset.masterBound='1';
  var host=input.parentElement;
  if(!host)return;
  host.style.position='relative';
  var panel=document.createElement('div');
  panel.className='master-barang-suggestions';
  panel.style.cssText='display:none;position:absolute;z-index:1000;left:0;right:0;top:100%;max-height:240px;overflow:auto;background:#fff;border:1px solid #cbd5e1;border-radius:9px;box-shadow:0 8px 22px rgba(15,23,42,.14);';
  host.appendChild(panel);
  var hide=function(){panel.style.display='none';};
  input.addEventListener('input',function(){
    input.dataset.kodeBarang='';
    var q=input.value.trim().toLocaleLowerCase('id-ID'),key=input.dataset.masterKib;
    if(!key||q.length<2){hide();return;}
    getMasterBarang(key,function(items){
      if(input.dataset.masterKib!==key||input.value.trim().toLocaleLowerCase('id-ID')!==q)return;
      var found=items.filter(function(item){return item.level5.toLocaleLowerCase('id-ID').indexOf(q)>=0;}).slice(0,30);
      panel.innerHTML=found.length?found.map(function(item,i){return '<button type="button" data-index="'+i+'" style="display:block;width:100%;text-align:left;padding:9px 11px;border:0;border-bottom:1px solid #e2e8f0;background:#fff;color:#1e293b;cursor:pointer;"><span style="display:block;font-size:12px;color:#64748b;">'+escapeHtmlApp(item.level4||'Kelompok KIB')+'</span><strong style="display:block;font-size:13px;font-weight:600;">'+escapeHtmlApp(item.level5)+'</strong></button>';}).join(''):'<div style="padding:10px 12px;color:#64748b;font-size:12px;">Nama barang tidak ditemukan pada master KIB ini.</div>';
      panel._items=found;panel._key=key;panel.style.display='block';
    });
  });
  panel.addEventListener('mousedown',function(event){
    var btn=event.target.closest('button[data-index]');if(!btn)return;
    event.preventDefault();
    var item=panel._items&&panel._items[Number(btn.dataset.index)];if(!item)return;
    if(panel._key!==input.dataset.masterKib)return;input.value=item.nama;input.dataset.kodeBarang=item.kode;input.dataset.masterKib=panel._key;hide();
  });
  input.addEventListener('blur',function(){setTimeout(hide,150);});
}
function aturMasterBarangRusakBerat() {
  if(view!=='aset_rb')return;
  var sel=document.getElementById('mjns'),j=sel?getJnsList('aset_rb')[Number(sel.value)]:null;
  var kibKey=j&&j.asal==='rusak'?j.to:'';
  var single=document.getElementById('mur');
  if(single){var oldSingleKib=single.dataset.masterKib||'';aktifkanAutocompleteMasterBarang(single,kibKey);if(oldSingleKib!==kibKey)single.dataset.kodeBarang='';single.placeholder=kibKey?'Cari nama barang sesuai master '+assetLabel(kibKey):'Nama aset sebelum reklasifikasi';}
  var rows=document.querySelectorAll('#daftar-aset-mutasi .mutasi-aset-nama');
  Array.prototype.forEach.call(rows,function(input){var oldKib=input.dataset.masterKib||'';if(oldKib!==kibKey)input.dataset.kodeBarang='';input.placeholder=kibKey?'Cari nama barang sesuai master '+assetLabel(kibKey):'Nama aset';input.dataset.masterKib=kibKey;});
}

function isMasterBarangKey(key){return Object.prototype.hasOwnProperty.call(MASTER_KIB_FILES,key||'');}
function masterKibAsalMutasi(k,j){
  if(k&&k.indexOf('kib_')===0)return k;
  if(k==='aset_tb')return 'aset_tb';
  if((k==='aset_mp'||k==='aset_rb')&&j&&j.to&&j.to.indexOf('kib_')===0)return j.to;
  return '';
}
function getJnsList(k) {
  if (k==='persediaan') return JNS.persediaan;
  if (k==='aset_mp') return JNS_KEMBALI_MP;
  if (k==='aset_rb') return JNS_PEMULIHAN_RB;
  var list = k==='aset_tb' ? JNS.tetap.filter(function(j){ return j.to!==k; }) : JNS.tetap.slice();
  if (['kib_b','kib_c','kib_e','kib_f'].indexOf(k)>=0) {
    list.splice(8, 0, { l:'Reklasifikasi Kurang ke Aset Ekstrakomptabel', a:'k', ekstrakomptabel:true });
  }
  return list;
}
function formatTanggalDok(s) {
  if (!s) return '';
  var nilai = String(s).trim();
  var p = nilai.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/);
  var namaBulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  if (p) {
    var tahun = p[1], bulanAngka = Number(p[2]), hari = Number(p[3]);
    if (bulanAngka >= 1 && bulanAngka <= 12) return hari + ' ' + namaBulan[bulanAngka - 1] + ' ' + tahun;
  }
  p = nilai.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (p) {
    var hari2 = Number(p[1]), bulan2 = Number(p[2]), tahun2 = p[3];
    if (bulan2 >= 1 && bulan2 <= 12) return hari2 + ' ' + namaBulan[bulan2 - 1] + ' ' + tahun2;
  }
  return nilai;
}
function buildReklasifikasiKembali(src, x) {
  var nama = String(x.ur || '[Nama Aset]').trim() || '[Nama Aset]';
  var asal = x.asal || '';
  if (!asal) {
    if (/Pinjam Pakai/i.test(x.jns||'')) asal='pinjam';
    else if (/Sewa/i.test(x.jns||'')) asal='sewa';
    else if (/PDAM/i.test(x.jns||'')) asal='pdam';
    else if (src==='aset_rb') asal='rusak';
  }
  var pihak = String(x.pihakPemanfaat || '').trim();
  var kalimat = '';
  if (src==='aset_rb' || asal==='rusak') {
    kalimat = 'Reklasifikasi Tambah dari Aset Rusak Berat – Pemulihan '+nama+' dari kondisi Rusak Berat setelah dilakukan perbaikan';
  } else if (asal==='pinjam') {
    kalimat = 'Reklasifikasi Tambah dari Aset Dimanfaatkan Pihak Lain – Pengembalian '+nama+' dari Pinjam Pakai'+(pihak ? ' oleh '+pihak : ' oleh Kejaksaan Negeri (Kejari)');
  } else if (asal==='sewa') {
    // Kompatibilitas data lama: nama penyewa mungkin masih digabung dengan nama aset memakai pemisah "|".
    var bagian = nama.split('|');
    var namaAset = (bagian[0]||'').trim() || nama;
    var penyewa = pihak || (bagian.length>1 ? bagian.slice(1).join('|').trim() : '');
    nama = namaAset;
    kalimat = 'Reklasifikasi Tambah dari Aset Dimanfaatkan Pihak Lain – Pengembalian '+nama+' dari Sewa'+(penyewa ? ' oleh '+penyewa : '');
  } else if (asal==='pdam') {
    kalimat = 'Reklasifikasi Tambah dari Aset Dimanfaatkan Pihak Lain – Pengembalian '+nama+' dari PDAM';
  } else {
    kalimat = 'Reklasifikasi Tambah dari Aset Dimanfaatkan Pihak Lain – Pengembalian '+nama+' dari pemanfaatan pihak lain';
  }
  var no = String(x.dok || '').trim(), tgl = x.tgl || '';
  if (no || tgl) kalimat += ' berdasarkan BAST'+(no ? ' Nomor '+no : '')+(tgl ? ' tanggal '+formatTanggalDok(tgl) : '');
  return kalimat + '.';
}

function sv() { if (!window.EREKON_CURRENT_USER && typeof window.EREKON_REMOTE_SAVE !== 'function') localStorage.setItem('spn_bmd_v2', JSON.stringify(db)); if (typeof window.EREKON_REMOTE_SAVE === 'function') window.EREKON_REMOTE_SAVE(db); }
function rp(n) { return new Intl.NumberFormat('id-ID').format(Math.round(n||0)); }
function round4(n) { return Number(Number(n || 0).toFixed(4)); }
function rpMutasi(n, digits) { var d = digits === 4 ? 4 : 2; return new Intl.NumberFormat('id-ID', { minimumFractionDigits:d, maximumFractionDigits:d }).format(Number(n||0)); }
function digitMutasi(rows, field) { return (rows||[]).some(function(x){ return Number(x[field]||0)!==0 && x.desimal===4; }) ? 4 : 2; }
function tglIndo(s) {
  if(!s) return "-";
  var d = new Date(s+"T00:00:00");
  var b = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  return d.getDate() + " " + b[d.getMonth()] + " " + d.getFullYear();
}
function getRows(k) {
  // Kelompok saldo non-mutasi (mis. akumulasi amortisasi/penyusutan) tidak memiliki daftar mutasi.
  // Perlakukan daftar yang belum ada sebagai array kosong agar paket BAR tetap dapat dibentuk.
  var sumberMutasi = db && db.mut && Array.isArray(db.mut[k]) ? db.mut[k] : [];
  var r = sumberMutasi.map(function(x, i) { return Object.assign({}, x, { auto:!!x.paired, idx:i }); });
  var assetKeys = ['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f','aset_tb'];
  // Aset masuk otomatis ke Aset Rusak Berat / Dimanfaatkan Pihak Lain.
  if (k === 'aset_rb' || k === 'aset_mp') {
    assetKeys.forEach(function(src) {
      var m = AKUN.find(function(a) { return a.k === src; });
      (db.mut[src]||[]).forEach(function(x) {
        if (x.to === k) r.push({ tgl:x.tgl, dok:x.dok, ur:x.ur || 'Reklasifikasi '+(m?m.nm:src), kodeBarang:x.kodeBarang||null, masterKib:x.masterKib||src, jns:'Reklasifikasi Masuk dari Aset Tetap', sourceJns:x.jns, sourceKey:src, sourceGroup:assetLabel(src), targetKey:k, jenisPemanfaatan:/Pinjam Pakai/i.test(x.jns||'')?'Pinjam Pakai':(/Sewa/i.test(x.jns||'')?'Sewa':(/PDAM/i.test(x.jns||'')?'PDAM':'')), pihakPemanfaat:x.pihakPemanfaat||'', t:x.k, k:0, desimal:x.desimal||2, auto:true });
      });
    });
  }
  // Pengembalian dari Aset Rusak Berat / Dimanfaatkan Pihak Lain ke KIB A-F.
  if (assetKeys.indexOf(k)>=0) {
    ['aset_rb','aset_mp'].forEach(function(src) {
      (db.mut[src]||[]).forEach(function(x) {
        if (x.to===k) r.push({ tgl:x.tgl, dok:x.dok, ur:buildReklasifikasiKembali(src,x), namaAset:x.ur||'[Nama Aset]', kodeBarang:x.kodeBarang||null, masterKib:x.masterKib||k, reklasifikasiText:buildReklasifikasiKembali(src,x), sourceKey:src, jns:'Reklasifikasi Masuk dari Aset Lainnya', asal:x.asal||'', sourceJns:x.jns||'', pihakPemanfaat:x.pihakPemanfaat||'', t:x.k, k:0, desimal:x.desimal||2, auto:true });
      });
    });
  }
  // Reklasifikasi antar-kelompok aset: mutasi masuk dibuat dari satu transaksi asal.
  assetKeys.forEach(function(src) {
    if (src===k) return;
    (db.mut[src]||[]).forEach(function(x) {
      if (x.internalReclass && x.to===k) r.push({
        id:x.id+'-REKLAS-IN', paired:true, internalReclass:true, sourceKey:src,
        sourceGroup:assetLabel(src), targetGroup:assetLabel(k), namaAsal:x.ur||'',
        namaTujuan:x.namaTujuan||'', kodeBarang:x.kodeBarangTujuan||null, masterKib:x.masterKibTujuan||k, tgl:x.tgl, dok:x.dok,
        ur:x.namaTujuan||x.ur||'', jns:'Reklasifikasi Masuk dari '+assetLabel(src),
        t:Number(x.k||0), k:0, desimal:x.desimal||2, auto:true
      });
    });
  });
  return r;
}
function assetLabel(k) { var a=AKUN.find(function(x){return x.k===k;}); return a ? a.nm.replace(/ \(KIB [A-F]\)/,'') : k; }
function saldoSimda(k) {
  if (k === 'persediaan') return null;

  var skpd = (db.skpd || []).find(function(s) {
    return String(s.id) === String(db.id.skpd);
  });

  if (!skpd) return null;

  var rows = db.simda && Array.isArray(db.simda.rows)
    ? db.simda.rows
    : [];

  var row = rows.find(function(r) {
    return String(r.kode || '').trim() === String(skpd.kode || '').trim();
  });

  if (!row || row.masterOnly === true) return null;

  var mapping = {
    kib_a: 'tanah',
    kib_b: 'peralatan_mesin',
    kib_c: 'gedung_bangunan',
    kib_d: 'jalan_irigasi_jaringan',
    kib_e: 'aset_tetap_lainnya',
    kib_f: 'konstruksi_dalam_pengerjaan',
    aset_rb: 'aset_rb',
    aset_tb: 'aset_tb',
    akum_amortisasi_atb: 'akum_amortisasi_atb',
    akum_penyusutan_aset_lainnya: 'akum_penyusutan_aset_lainnya'
  };

  if (k === 'aset_mp') {
    return Number(row.sewa || 0) +
      Number(row.pinjam_pakai || 0) +
      Number(row.pdam || 0);
  }

  var kolom = mapping[k];

  return kolom ? Number(row[kolom] || 0) : null;
}
function rekap(k) {
  var aw = round4(db.awal[k] || 0);
  var rows = getRows(k);
  var t = 0, kr = 0;

  rows.forEach(function(x) {
    t += Number(x.t || 0);
    kr += Number(x.k || 0);
  });
  t = round4(t);
  kr = round4(kr);

  var ap = round4(aw + t - kr);
  var simda = saldoSimda(k);
  var ag = round4(simda === null ? Number(db.peng[k] || 0) : simda);

  return {
    aw: aw,
    t: t,
    k: kr,
    ap: ap,
    ag: ag,
    sel: round4(ap - ag),
    rows: rows
  };
}
window.bukaNotifikasiOperator = function(el) {
  document.querySelectorAll('.nav-link').forEach(function(n){ n.classList.remove('active'); });
  if (el) el.classList.add('active');
  toggleMenu(false);
  var button = document.querySelector('.notification-toggle');
  if (button) button.click();
};
window.bukaProfilOperator = function(el) {
  window.go('profil', el || null);
};
window.keluarOperatorSidebar = function() {
  var button = document.querySelector('.account-logout');
  if (button) button.click();
};
window.go = function(v, el) {
  var currentUser = window.EREKON_CURRENT_USER;
  if (currentUser && currentUser.role === 'operator' && ['master_skpd','master_pejabat','users'].indexOf(v) !== -1) {
    v = 'dashboard';
    el = null;
  }
  if (currentUser && currentUser.role === 'operator' && ['monitoring','verifikasi','audit'].indexOf(v) !== -1) {
    v = 'dashboard';
    el = null;
  }
  // Do not carry an edit index into a different module.
  editIdx = null;
  view = v;
  document.querySelectorAll('.nav-link').forEach(function(n){ n.classList.remove('active'); });
  if(el) el.classList.add('active');
  else if(v==='profil'){
    var profileNav=document.querySelector('[data-account-menu="true"].nav-link');
    if(profileNav)profileNav.classList.add('active');
  }
  toggleMenu(false);
  render();
};

function syncActiveSkpdSelector() {
  var select = document.getElementById('activeSkpdSelect');
  if (!select) return;
  var list = Array.isArray(db.skpd) ? db.skpd : [];
  var currentUser = window.EREKON_CURRENT_USER;
  var current = String(db.id && db.id.skpd != null ? db.id.skpd : '');
  select.innerHTML = list.map(function(sk) {
    return '<option value="' + escapeHtmlApp(sk.id) + '">' + escapeHtmlApp(sk.nama) + '</option>';
  }).join('');
  if (!list.length) {
    select.innerHTML = '<option value="">Belum ada Master SKPD</option>';
    select.disabled = true;
    return;
  }
  select.disabled = false;
  if (!list.some(function(sk) { return String(sk.id) === current; })) current = String(list[0].id);
  select.value = current;
}

window.gantiSkpdAktif = function(id) {
  var target = (db.skpd || []).find(function(sk) { return String(sk.id) === String(id); });
  if (!target) { syncActiveSkpdSelector(); return; }
  var sebelumnya = db.id.skpd;
  if (String(sebelumnya) === String(target.id)) return;

  var formMutasi = document.getElementById('mjns');
  var adaDraft = editIdx !== null;
  ['mur','mnil','mdok','mnamatujuan','mpihak','mpemberi','mnomorSKPenghapusan','mtanggalSKPenghapusan'].forEach(function(idField) {
    var field = document.getElementById(idField);
    if (field && String(field.value || '').trim()) adaDraft = true;
  });
  var daftarAset = document.getElementById('daftar-aset-mutasi');
  if (daftarAset && daftarAset.querySelectorAll('input').length) {
    Array.prototype.forEach.call(daftarAset.querySelectorAll('input'), function(field) {
      if (String(field.value || '').trim()) adaDraft = true;
    });
  }
  if (formMutasi && adaDraft && !window.confirm('Masih ada isian mutasi yang mungkin belum disimpan. Simpan mutasi terlebih dahulu sebelum berpindah SKPD. Lanjutkan dan tinggalkan isian ini?')) {
    syncActiveSkpdSelector();
    return;
  }

  var pindah = function() {
    db.id.skpd = target.id;
    editIdx = null;
    sv();

    // Dashboard: perbarui hanya bagian yang bergantung pada SKPD aktif.
    // Halaman dan kartu Monitoring tidak perlu dirender atau dimuat ulang.
    if (view === 'dashboard') {
      perbaruiRingkasanDashboardAktif();
      syncActiveSkpdSelector();
    } else {
      render();
    }

    if (typeof window.EREKON_WAIT_FOR_SAVE === 'function') {
      window.EREKON_WAIT_FOR_SAVE(function(ok, error) {
        if (ok) return;
        db.id.skpd = sebelumnya;
        sv();
        render();
        window.alert('Pergantian SKPD dibatalkan karena penyimpanan belum berhasil. Data tetap dibuka pada SKPD sebelumnya. ' + (error && error.message ? error.message : ''));
      });
    }
  };

  if (typeof window.EREKON_WAIT_FOR_SAVE === 'function') {
    window.EREKON_WAIT_FOR_SAVE(function(ok, error) {
      if (!ok) {
        syncActiveSkpdSelector();
        window.alert('SKPD belum dapat diganti karena perubahan sebelumnya belum berhasil disimpan. ' + (error && error.message ? error.message : ''));
        return;
      }
      pindah();
    });
  } else {
    pindah();
  }
};
window.ubahSkpdAktif = function(arah) {
  var list = Array.isArray(db.skpd) ? db.skpd : [];
  if (!list.length) return;
  var current = list.findIndex(function(sk) { return String(sk.id) === String(db.id && db.id.skpd); });
  if (current < 0) current = 0;
  var tujuan = (current + (arah < 0 ? -1 : 1) + list.length) % list.length;
  if (tujuan === current) return;
  window.gantiSkpdAktif(list[tujuan].id);
};
window.toggleNavGroup = function(id, btn) { var g=document.getElementById(id); if(!g)return; g.classList.toggle('open'); if(btn)btn.classList.toggle('open',g.classList.contains('open')); };
function toggleMenu(force){var sb=document.getElementById('sidebar'),sh=document.getElementById('mobileShade');if(!sb||!sh)return;var open=typeof force==='boolean'?force:!sb.classList.contains('open');sb.classList.toggle('open',open);sh.classList.toggle('show',open);}
function setBottom(el){document.querySelectorAll('.mobile-bottom button').forEach(function(b){b.classList.remove('active')});if(el)el.classList.add('active');}

function vOperatorTabNav(items, activeKey, title, hint) {
  return '<div class="card operator-tab-card"><div class="ch"><h2>'+title+'</h2><span class="bdg">'+hint+'</span></div><div class="operator-tabs" role="tablist">' +
    items.map(function(item) {
      var active = item.k === activeKey;
      var count = Array.isArray(db.mut[item.k]) ? db.mut[item.k].length : 0;
      var parts = item.label.split(' · ');
      var kibIcons = {kib_a:'icon-kib-a-tanah',kib_b:'icon-kib-b-mesin',kib_c:'icon-kib-c-gedung',kib_d:'icon-kib-d-jalan',kib_e:'icon-kib-e-lainnya',kib_f:'icon-kib-f-konstruksi',aset_rb:'icon-aset-rusak-berat',aset_tb:'icon-aset-dimanfaatkan',aset_mp:'icon-aset-tak-berwujud'};
      var icon = kibIcons[item.k] || '';
      var iconHtml = icon ? '<svg class="operator-tab-icon" aria-hidden="true" focusable="false"><use href="#'+icon+'"></use></svg>' : '';
      var labelHtml = '<span class="operator-tab-label"><span class="operator-tab-code">'+parts[0]+'</span><span class="operator-tab-name">'+(parts[1]||'')+'</span></span>';
      return '<button type="button" role="tab" aria-selected="'+(active?'true':'false')+'" class="operator-tab'+(active?' active':'')+(icon?' has-icon':'')+'" onclick="go(\''+item.k+'\',null)">'+iconHtml+labelHtml+'<span class="operator-tab-count">'+count+'</span></button>';
    }).join('') + '</div></div>';
}
function vOperatorMutasi() {
  var items = [
    {k:'kib_a', label:'KIB A · Tanah'},
    {k:'kib_b', label:'KIB B · Peralatan dan Mesin'},
    {k:'kib_c', label:'KIB C · Gedung dan Bangunan'},
    {k:'kib_d', label:'KIB D · Jalan, Irigasi dan Jaringan'},
    {k:'kib_e', label:'KIB E · Aset Tetap Lainnya'},
    {k:'kib_f', label:'KIB F · Konstruksi Dalam Pengerjaan'}
  ];
  return vOperatorTabNav(items, null, 'Aset Tetap', 'Pilih kelompok KIB') +
    '<div class="card operator-tab-hint">Pilih tab KIB di atas untuk membuka formulir dan rincian mutasi.</div>';
}
function vOperatorAsetLainnya() {
  var items = [
    {k:'aset_rb', label:'Rusak Berat'},
    {k:'aset_tb', label:'ATB'},
    {k:'aset_mp', label:'Dimanfaatkan Pihak Lain'}
  ];
  return vOperatorTabNav(items, null, 'Aset Lainnya', 'Pilih kelompok aset') +
    '<div class="card operator-tab-hint">Pilih tab untuk membuka formulir dan rincian aset.</div>';
}

function render() {
  var toolbar = document.querySelector('.skpd-toolbar');
  var currentUser = window.EREKON_CURRENT_USER || {};
  var showSkpdToolbar = view !== 'profil' && (view === 'dashboard' || currentUser.role === 'operator');
  if (toolbar) toolbar.style.setProperty('display', showSkpdToolbar ? 'flex' : 'none', 'important');
  var el = document.getElementById('app'), pt = document.getElementById('ptitle');
function vProfilAkun() {
  var user = window.EREKON_CURRENT_USER || {};
  var role = user.role === 'admin' ? 'Administrator' : 'Operator';
  var nama = escapeHtmlApp(user.name || user.fullName || '-');
  var username = escapeHtmlApp(user.username || '-');
  var status = String(user.status || user.accountStatus || 'active').toLowerCase();
  var statusLabel = /inactive|nonaktif|disabled/.test(status) ? 'Nonaktif' : /pending|menunggu/.test(status) ? 'Menunggu Persetujuan' : 'Aktif';
  var skpdNames = Array.isArray(window.EREKON_PROFILE_SKPDS) ? window.EREKON_PROFILE_SKPDS.map(function(item){return item && item.name ? item.name : '';}).filter(Boolean) : [];
  if (user.role === 'operator') {
    if (!window.EREKON_PROFILE_SKPD_LOADING && !window.EREKON_PROFILE_SKPD_LOADED && typeof window.EREKON_API_CALL_PROFILE_SKPD === 'function') {
      window.EREKON_PROFILE_SKPD_LOADING = true;
      window.EREKON_API_CALL_PROFILE_SKPD(function(result) {
        window.EREKON_PROFILE_SKPD_LOADING = false;
        window.EREKON_PROFILE_SKPD_LOADED = true;
        window.EREKON_PROFILE_SKPDS = Array.isArray(result && result.skpds) ? result.skpds : (result && result.skpd ? [result.skpd] : []);
        if (window.view === 'profil') render();
      }, function(error) {
        window.EREKON_PROFILE_SKPD_LOADING = false;
        window.EREKON_PROFILE_SKPD_LOADED = true;
        window.EREKON_PROFILE_SKPD_ERROR = true;
        window.EREKON_PROFILE_SKPD_ERROR_MESSAGE = error && error.message ? error.message : 'Kesalahan tidak diketahui';
        if (window.view === 'profil') render();
      });
    }
  }
  var initials = String(user.name || user.username || 'U').trim().split(/\s+/).slice(0,2).map(function(part){return part.charAt(0).toUpperCase();}).join('');
  return '<div class="profile-page">' +
    '<section class="card profile-hero"><div class="profile-avatar">'+escapeHtmlApp(initials || 'U')+'</div><div class="profile-hero-copy"><span class="profile-eyebrow">PROFIL PENGGUNA</span><h2>'+nama+'</h2><p>'+escapeHtmlApp(role)+'</p><span class="profile-status '+(statusLabel==='Aktif'?'is-active':'')+'">'+escapeHtmlApp(statusLabel)+'</span></div></section>' +
    '<section class="card profile-section"><h3>Informasi Akun</h3><div class="profile-details">' +
      '<div class="profile-detail"><span>Nama lengkap</span><strong>'+nama+'</strong></div>' +
      '<div class="profile-detail"><span>Username</span><strong>'+username+'</strong></div>' +
      '<div class="profile-detail"><span>Peran akun</span><strong>'+escapeHtmlApp(role)+'</strong></div>' +
      (user.role === 'operator' ? '<div class="profile-detail profile-skpd-detail"><span>SKPD penugasan</span>'+(skpdNames.length ? '<ol class="profile-skpd-list">'+skpdNames.map(function(name){return '<li>'+escapeHtmlApp(name)+'</li>';}).join('')+'</ol>' : '<strong>'+escapeHtmlApp(window.EREKON_PROFILE_SKPD_ERROR ? 'Gagal memuat penugasan' : (window.EREKON_PROFILE_SKPD_LOADING ? 'Memuat penugasan…' : 'Belum terhubung'))+'</strong>')+'</div>' : '') +
      '<div class="profile-detail"><span>Status akun</span><strong>'+escapeHtmlApp(statusLabel)+'</strong></div>' +
    '</div><p class="profile-note">Informasi identitas ditampilkan sesuai data akun dan tidak dapat diubah dari halaman ini.</p></section>' +
    '<section class="card profile-section"><h3>Keamanan Akun</h3><div class="profile-action-row"><div><strong>Kata sandi</strong><p>Perbarui kata sandi untuk menjaga keamanan akun.</p></div><button type="button" class="btn btn-p" onclick="window.gantiPasswordAkun&&window.gantiPasswordAkun()">Ganti Password</button></div></section>' +
    (user.role === 'admin' ? '<section class="card profile-section profile-admin-actions"><h3>Tindakan Administrator</h3><p class="profile-note">Fitur administrasi tetap tersedia melalui tombol tindakan di header.</p><div id="profileAdminActions"></div></section>' : '') +
    '<section class="profile-logout"><button type="button" class="btn profile-logout-button" onclick="keluarOperatorSidebar()"><span aria-hidden="true">↪</span> Keluar dari Akun</button></section>' +
  '</div>';
}

  if(view==='profil') { pt.innerText="Profil Akun"; el.innerHTML=vProfilAkun(); }
  else if(view==='dashboard') { var loggedInUser=window.EREKON_CURRENT_USER||{}; pt.innerText=loggedInUser.name||loggedInUser.username||"Dasboard"; el.innerHTML=vDash(); if(window.EREKON_CURRENT_USER&&window.EREKON_CURRENT_USER.role==="admin")muatStatusRekonsiliasi(); else { muatDashboardMonitoringOperator(); } }
  else if(view==='operator_mutasi') { pt.innerText="Aset Tetap"; el.innerHTML=vOperatorMutasi(); }
  else if(view==='operator_aset_lainnya') { pt.innerText="Aset Lainnya"; el.innerHTML=vOperatorAsetLainnya(); }
  else if(view==='operator_monitoring') { pt.innerText="Monitoring Rekonsiliasi"; el.innerHTML=vOperatorMonitoring(); muatOperatorMonitoring(); }
  else if(view==='identitas') { pt.innerText="Identitas Berita Acara Rekonsiliasi"; el.innerHTML=vIdentitas(); }
  else if(view==='monitoring') { pt.innerText="Monitoring Rekonsiliasi SKPD"; el.innerHTML=vMonitoring(); muatStatusRekonsiliasi(); }
  else if(view==='verifikasi') { pt.innerText="Monitoring Rekonsiliasi SKPD"; el.innerHTML=vMonitoring(); muatStatusRekonsiliasi(); }
  else if(view==='audit') { pt.innerText="Audit Aktivitas"; el.innerHTML=vAudit(); muatAuditAktivitas(); }
  else if(view==='saldo_awal') { pt.innerText="Lampiran 1: Saldo Awal BMD"; el.innerHTML=vAwal(); }
  else if(view==='saldo_akhir') { pt.innerText="Lampiran 2: Saldo Akhir & Rekon"; el.innerHTML=vAkhir(); }
  else if(view==='saldo_simda') { pt.innerText="Saldo Akhir SIMDA"; el.innerHTML=vSaldoSimda(); }
  else if(view==='cetak') { pt.innerText="Cetak & Ekspor Paket BAR V.2"; el.innerHTML=vCetak(); }
  else if(view==='master_skpd') { pt.innerText="Master Data SKPD"; el.innerHTML=vSkpd(); }
  else if(view==='master_pejabat') { pt.innerText="Master Pejabat BKAD"; el.innerHTML=vPejabat(); }
  else if(view==='users') { pt.innerText="Manajemen Pengguna"; el.innerHTML=vManajemenPengguna(); muatDaftarPengguna(); muatNamaOperatorDiizinkan(); muatPermohonanOperator(); muatPenanggungJawabSKPD(); }
  else {
    var m = AKUN.find(function(a){ return a.k===view; });
    pt.innerText = "Mutasi " + m.gol + " - " + m.nm;
    el.innerHTML = vMutasi(m);
  }
  var user = window.EREKON_CURRENT_USER;
  var isAdminUser = !!user && user.role === 'admin';
  var isOperatorUser = !!user && user.role === 'operator';
  document.querySelectorAll('[data-operator-only="true"]').forEach(function(item) {
    item.style.display = isOperatorUser ? '' : 'none';
  });
  document.querySelectorAll('[data-account-menu="true"]').forEach(function(item) {
    item.style.display = (isAdminUser || isOperatorUser) ? '' : 'none';
  });
  var monitoringGroup = document.getElementById('group-monitoring');
  if (monitoringGroup) monitoringGroup.style.display = isAdminUser ? '' : 'none';
  var rekonsiliasiGroup = document.getElementById('group-rekonsiliasi');
  if (rekonsiliasiGroup) rekonsiliasiGroup.style.display = isAdminUser ? '' : 'none';
  var systemGroup = document.getElementById('group-sistem');
  if (systemGroup) systemGroup.style.display = isAdminUser ? '' : 'none';
  document.querySelectorAll('[data-admin-only="true"]').forEach(function(item) {
    item.style.display = isAdminUser ? '' : 'none';
  });
  var viewReadOnly = ['saldo_awal','saldo_simda','master_skpd','master_pejabat'];
  // Operator boleh mengubah nomor, tanggal, dan periode BAR dari kartu identitas.
  // Kontrol administrasi pejabat/master tetap berada di modul khusus administrator.
  if (user && user.role === 'operator' && viewReadOnly.indexOf(view) !== -1) {
    // Tampilan operator tetap bersih; kontrol modul baca-saja tetap dinonaktifkan.
    el.querySelectorAll('input,select,textarea,button').forEach(function(control) { control.disabled = true; });
  }
  if (user && user.role === 'operator') {
    var masterShortcut = el.querySelector('.quick[onclick*="master_skpd"]');
    if (masterShortcut) masterShortcut.remove();
  }
  syncActiveSkpdSelector();
  if(window.muatNotifikasi)window.muatNotifikasi();
  initSaldoScroll();
}

function initSaldoScroll() {
  var targetViews = ['saldo_awal', 'saldo_simda'];
  if (targetViews.indexOf(view) === -1) return;

  var app = document.getElementById('app');
  if (!app) return;
  var table = app.querySelector('table.saldo-table');
  if (!table) return;

  // Pastikan hanya ada satu pembungkus tanpa overflow scroll lama.
  var wrap = table.parentElement;
  if (!wrap.classList.contains('saldo-scroll')) {
    var newWrap = document.createElement('div');
    newWrap.className = 'saldo-scroll';
    table.parentNode.insertBefore(newWrap, table);
    newWrap.appendChild(table);
    wrap = newWrap;
  }
  table.classList.add('saldo-simda-table');

  var topScroll = wrap.previousElementSibling;
  if (!topScroll || !topScroll.classList.contains('saldo-scroll-top')) {
    topScroll = document.createElement('div');
    topScroll.className = 'saldo-scroll-top';
    topScroll.setAttribute('role', 'scrollbar');
    topScroll.setAttribute('aria-label', 'Geser tabel secara horizontal');
    topScroll.setAttribute('aria-orientation', 'horizontal');
    topScroll.tabIndex = 0;
    var track = document.createElement('div');
    track.className = 'saldo-scroll-top-track';
    topScroll.appendChild(track);
    wrap.parentNode.insertBefore(topScroll, wrap);
  }

  var trackEl = topScroll.firstElementChild;
  var syncing = false;
  function applyHorizontalOffset(offset) {
    // Dua kolom identitas (Kode dan Nama Satker) tetap diam.
    Array.prototype.forEach.call(table.rows, function(row) {
      Array.prototype.forEach.call(row.cells, function(cell, index) {
        cell.style.transform = index < 2 ? '' : 'translateX(-' + offset + 'px)';
      });
    });
  }
  function updateTrack() {
    var width = table.scrollWidth;
    var available = wrap.clientWidth;
    trackEl.style.width = Math.max(width, available) + 'px';
    topScroll.style.display = width > available + 1 ? 'block' : 'none';
    var appBar = document.querySelector('.main .bar');
    var barHeight = appBar ? appBar.getBoundingClientRect().height : 0;
    topScroll.style.top = barHeight + 'px';
    table.style.setProperty('--saldo-header-top', (barHeight + topScroll.offsetHeight) + 'px');
    applyHorizontalOffset(topScroll.scrollLeft);
  }
  topScroll.onscroll = function() {
    if (syncing) return;
    syncing = true;
    applyHorizontalOffset(topScroll.scrollLeft);
    syncing = false;
  };
  topScroll.onkeydown = function(event) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      topScroll.scrollLeft += event.key === 'ArrowRight' ? 80 : -80;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      topScroll.scrollLeft = event.key === 'Home' ? 0 : topScroll.scrollWidth;
    }
  };

  updateTrack();
  if (typeof ResizeObserver !== 'undefined') {
    if (topScroll._saldoResizeObserver) topScroll._saldoResizeObserver.disconnect();
    topScroll._saldoResizeObserver = new ResizeObserver(updateTrack);
    topScroll._saldoResizeObserver.observe(wrap);
    topScroll._saldoResizeObserver.observe(table);
  } else {
    window.addEventListener('resize', updateTrack);
  }
}
function periodeRekonsiliasiAktif() {
  var tahun = String(db.id.tgl || "").slice(0, 4);
  return String(db.id.per || "TAHUNAN") + (tahun ? " " + tahun : "");
}
function identitasBARKey(skpdId) { return String(skpdId || '') + '::' + periodeRekonsiliasiAktif(); }
function dataMasterIdentitasBAR(role, skpd, pj) {
  if (role === 'kepalaSkpd') return { nama:skpd.ka || skpd.kaNama || '', nip:skpd.kaNip || '', gol:skpd.kaGol || '', jabatan:getJabatanKepalaSkpd(skpd.nama) };
  if (role === 'pengurusPengguna') return { nama:skpd.pb || skpd.pbNama || '', nip:skpd.pbNip || '', gol:skpd.pbGol || '', jabatan:'Pengurus Barang Pengguna' };
  if (role === 'pengurusPengelola') return { nama:pj.kbNama || '', nip:pj.kbNip || '', gol:pj.kbGol || '', jabatan:'Kepala Bidang Pengelolaan Barang Milik Daerah' };
  return { nama:pj.kaNama || '', nip:pj.kaNip || '', gol:pj.kaGol || '', jabatan:'Kepala BKAD' };
}
function identitasBARAktif(skpd, pj, buat) {
  var key = identitasBARKey(skpd.id || db.id.skpd);
  if (!db.identitasBAR[key] || typeof db.identitasBAR[key] !== 'object' || Array.isArray(db.identitasBAR[key])) {
    if (buat === false) return {};
    db.identitasBAR[key] = {};
  }
  return db.identitasBAR[key];
}
function nilaiIdentitasBAR(role, skpd, pj) {
  var master = dataMasterIdentitasBAR(role, skpd, pj), saved = identitasBARAktif(skpd, pj, false)[role] || {};
  var khusus = saved.sumber === 'khusus';
  return { sumber:khusus ? 'khusus' : 'master', nama:khusus ? (saved.nama ?? master.nama) : master.nama,
    nip:khusus ? (saved.nip ?? master.nip) : master.nip, gol:khusus ? (saved.gol ?? master.gol) : master.gol,
    jabatan:khusus ? (saved.jabatan ?? master.jabatan) : master.jabatan };
}
window.ubahSumberIdentitasBAR = function(role, sumber) {
  var skpd = (db.skpd || []).find(function(x) { return String(x.id) === String(db.id.skpd); }) || db.skpd[0] || {}, pj = db.pj || {};
  if (['kepalaSkpd','pengurusPengguna','pengurusPengelola','kepalaBkad'].indexOf(role) < 0) return;
  var map = identitasBARAktif(skpd, pj, true), master = dataMasterIdentitasBAR(role, skpd, pj);
  var saved = map[role] && typeof map[role] === 'object' ? map[role] : {};
  if (sumber === 'khusus') map[role] = { sumber:'khusus',
    nama:Object.prototype.hasOwnProperty.call(saved,'nama')?saved.nama:master.nama,
    nip:Object.prototype.hasOwnProperty.call(saved,'nip')?saved.nip:master.nip,
    gol:Object.prototype.hasOwnProperty.call(saved,'gol')?saved.gol:master.gol,
    jabatan:Object.prototype.hasOwnProperty.call(saved,'jabatan')?saved.jabatan:master.jabatan
  };
  else map[role] = Object.assign({}, saved, { sumber:'master' });
  sv(); render();
};
window.ubahFieldIdentitasBAR = function(role, field, value) {
  var skpd = (db.skpd || []).find(function(x) { return String(x.id) === String(db.id.skpd); }) || db.skpd[0] || {}, pj = db.pj || {};
  if (['kepalaSkpd','pengurusPengguna','pengurusPengelola','kepalaBkad'].indexOf(role) < 0 ||
      ['nama','nip','gol','jabatan'].indexOf(field) < 0) return;
  var map = identitasBARAktif(skpd, pj, true);
  if (!map[role] || map[role].sumber !== 'khusus') return;
  map[role][field] = String(value || ''); sv();
};
function editorIdentitasBAR(role, title, skpd, pj) {
  var value = nilaiIdentitasBAR(role, skpd, pj);
  var fields = [{key:'nama',label:'Nama'},{key:'nip',label:'NIP'},{key:'gol',label:'Pangkat/Golongan'},{key:'jabatan',label:'Jabatan'}];
  var html = '<section><h4>'+title+'</h4><div class="fg"><label>Sumber Identitas</label><select onchange="ubahSumberIdentitasBAR(&quot;'+role+'&quot;,this.value)">'+
    '<option value="master"'+(value.sumber==='master'?' selected':'')+'>Gunakan data Master</option>'+
    '<option value="khusus"'+(value.sumber==='khusus'?' selected':'')+'>Gunakan identitas lain untuk BAR ini</option></select></div>';
  fields.forEach(function(field) {
    html += '<div class="fg"><label>'+field.label+'</label><input '+(value.sumber==='master'?'readonly ':'')+
      'value="'+escapeHtmlApp(value[field.key]||'')+'" '+
      (value.sumber==='khusus'?'onchange="ubahFieldIdentitasBAR(&quot;'+role+'&quot;,&quot;'+field.key+'&quot;,this.value)"':'')+'></div>';
  });
  return html+'</section>';
}
function identitasBARUntukCetak(skpd, pj) {
  var result = {};
  ['kepalaSkpd','pengurusPengguna','pengurusPengelola','kepalaBkad'].forEach(function(role) { result[role] = nilaiIdentitasBAR(role,skpd,pj); });
  return result;
}
function vIdentitas() {
  var skpd=(db.skpd||[]).find(function(x){return String(x.id)===String(db.id.skpd);})||db.skpd[0]||{};
  var admin=!!window.EREKON_CURRENT_USER&&window.EREKON_CURRENT_USER.role==="admin", pj=db.pj||{};
  return '<div class="card"><div class="ch"><h2>Identitas Berita Acara Rekonsiliasi</h2><span class="bdg">Data utama BAR</span></div>'+
    '<div class="fg"><label>SKPD Aktif</label><input readonly value="'+escapeHtmlApp(skpd.nama||"Belum dipilih")+'"></div>'+
    '<div class="g2"><div class="fg"><label>Nomor Berita Acara</label><input value="'+escapeHtmlApp(db.id.no)+'" onchange="db.id.no=this.value;sv();"></div><div class="fg"><label>Tanggal Rekonsiliasi</label><input type="date" value="'+escapeHtmlApp(db.id.tgl)+'" onchange="db.id.tgl=this.value;sv();render();"></div></div>'+
    '<div class="fg"><label>Periode</label><select onchange="db.id.per=this.value;sv();render();"><option '+(db.id.per==="SEMESTER I"?"selected":"")+'>SEMESTER I</option><option '+(db.id.per==="SEMESTER II"?"selected":"")+'>SEMESTER II</option><option '+(db.id.per==="TAHUNAN"?"selected":"")+'>TAHUNAN</option></select></div>'+
    '<div id="operatorReconNotice" style="display:none;margin:14px 0"></div><div class="divider"></div><h3>Identitas Para Pihak</h3>'+
    '<p style="font-size:12px;color:#64748b">Setiap identitas dapat menggunakan data Master atau disesuaikan khusus untuk BAR pada SKPD dan periode aktif. Perubahan khusus tidak mengubah data Master.</p>'+
    '<div class="g2">'+editorIdentitasBAR('kepalaSkpd','PIHAK I — Kepala SKPD / Pengguna Barang',skpd,pj)+
    editorIdentitasBAR('pengurusPengguna','Pengurus Barang Pengguna',skpd,pj)+
    editorIdentitasBAR('pengurusPengelola','PIHAK II — Pengurus Barang Pengelola',skpd,pj)+
    editorIdentitasBAR('kepalaBkad','Pejabat Penatausahaan Barang — Kepala BKAD',skpd,pj)+'</div>'+
    (admin?'<button class="btn" onclick="go(&quot;master_pejabat&quot;)">Kelola Master Pejabat</button>':'<div style="margin-top:16px;padding:14px;background:#f1f6fc;border-radius:10px"><b>Pengajuan Verifikasi</b><p style="font-size:12px;color:#64748b">Pastikan data rekonsiliasi dan sembilan lampiran Paket BAR sudah diperiksa.</p><button class="btn btn-p" onclick="ajukanVerifikasi()">Ajukan Verifikasi</button></div>')+'</div>';
}
window.ajukanVerifikasi=function(){
  if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=="operator")return alert("Pengajuan hanya dapat dilakukan operator.");
  if(!db.id.skpd||!db.id.no||!db.id.tgl||!db.id.per)return alert("Lengkapi SKPD, nomor BAR, tanggal, dan periode.");
  if(!confirm("Ajukan rekonsiliasi ini untuk diverifikasi administrator? Pastikan seluruh sembilan lampiran sudah diperiksa."))return;
  var compareKeys=AKUN.map(function(a){return a.k;}).concat(["akum_amortisasi_atb","akum_penyusutan_aset_lainnya"]);var differences=compareKeys.filter(function(key){return rekap(key).sel!==0;});if(differences.length)return alert("Pengajuan belum dapat dilakukan. Masih ada selisih dengan SIMDA pada: "+differences.join(", ")+". Selesaikan seluruh selisih terlebih dahulu.");
  var done=function(ok,error){if(!ok)return alert("Pengajuan dibatalkan karena data belum tersimpan. "+(error&&error.message||""));window.EREKON_SUBMIT_RECON(db.id.skpd,periodeRekonsiliasiAktif(),function(){alert("Pengajuan berhasil. Status: Menunggu Verifikasi.");render();},function(err){alert(err&&err.message||"Pengajuan gagal.");});};
  if(window.EREKON_WAIT_FOR_SAVE)window.EREKON_WAIT_FOR_SAVE(done);else done(true);
};
function vMonitoring(){return '<div class="card"><div class="ch"><h2>Verifikasi Rekonsiliasi dan BAR</h2><span class="bdg">'+escapeHtmlApp(periodeRekonsiliasiAktif())+'</span></div><p style="font-size:12px;color:#64748b">Persetujuan hasil rekon belum berarti selesai. Periksa BAR bertanda tangan sebelum mengesahkan penyelesaian.</p><div id="verifikasiTable" class="table-wrap">Memuat pengajuan...</div></div><div class="card"><div class="ch"><h2>Rekonsiliasi Gabungan</h2><span class="bdg">'+escapeHtmlApp(periodeRekonsiliasiAktif())+'</span></div><p style="font-size:12px;color:#64748b">Satu pengajuan, verifikasi, dan BAR untuk setiap kelompok. Pemeriksaan tetap ditampilkan per anggota SKPD.</p><div id="groupReconciliationAdmin" class="table-wrap">Memuat kelompok...</div></div><div class="card"><div class="ch"><h2>Monitoring Rekonsiliasi SKPD</h2><span class="bdg">'+escapeHtmlApp(periodeRekonsiliasiAktif())+'</span></div><p style="font-size:12px;color:#64748b">Status Selesai Rekon hanya setelah hasil disetujui dan BAR bertanda tangan kedua pihak diverifikasi Admin.</p><div id="monitoringTable" class="table-wrap">Memuat data...</div></div>';}
function vVerifikasi(){return vMonitoring();}
function vAudit(){return '<div class="card"><div class="ch"><h2>Audit Aktivitas</h2><button class="btn" onclick="muatAuditAktivitas()">Muat Ulang</button></div><p style="font-size:12px;color:#64748b">Riwayat login, perubahan data, pengelolaan pengguna, verifikasi, dan pencetakan.</p><div id="auditTable" class="table-wrap">Memuat audit aktivitas...</div></div>';}
function labelStatusRekon(s){return ({belum_mulai:"Belum Rekon",dalam_proses:"Dalam Proses",menunggu_verifikasi:"Menunggu Verifikasi",disetujui_menunggu_bar:"Disetujui – Menunggu BAR",menunggu_verifikasi_bar:"Menunggu Verifikasi BAR",selesai:"Selesai Rekon",perlu_perbaikan:"Perlu Perbaikan"})[s]||"Belum Rekon";}
function persentaseProgresRekon(status){return ({belum_mulai:0,dalam_proses:25,perlu_perbaikan:40,menunggu_verifikasi:65,disetujui_menunggu_bar:80,menunggu_verifikasi_bar:90,selesai:100})[status]??0;}
function htmlProgresRekon(status){var p=persentaseProgresRekon(status);var cls=p===100?"complete":p===0?"empty":"active";return '<div class="monitoring-progress '+cls+'"><span class="monitoring-progress-track"><i style="width:'+p+'%"></i></span><b>'+p+'%</b></div>';}
window.adminMonitoringFilter=window.adminMonitoringFilter||"all";
window.filterAdminMonitoringStatus=function(status){window.adminMonitoringFilter=status||"all";window.renderAdminMonitoringTable();document.querySelectorAll(".admin-monitoring-filter").forEach(function(el){el.classList.toggle("is-active",el.getAttribute("data-status")===window.adminMonitoringFilter);});};
window.renderAdminMonitoringTable=function(){var mt=document.getElementById("monitoringTable");if(!mt||!document.querySelector(".admin-monitoring-card"))return;var rows=window.adminMonitoringRows||[];var selected=window.adminMonitoringFilter||"all";var processStatuses=["dalam_proses","menunggu_verifikasi","disetujui_menunggu_bar","menunggu_verifikasi_bar","perlu_perbaikan"];var filtered=selected==="all"?rows:selected==="proses"?rows.filter(function(x){return processStatuses.indexOf(x.status.status)>=0;}):rows.filter(function(x){return x.status.status===selected;});var shown=filtered.slice(0,5);var title=selected==="all"?"Seluruh SKPD":selected==="proses"?"Proses · Semua Tahapan":labelStatusRekon(selected);var table='<div class="admin-monitoring-filter-caption">'+title+' · '+filtered.length+' SKPD</div><table><thead><tr><th>Kode</th><th>Nama SKPD</th><th>Status</th><th>Progres</th><th>Catatan</th></tr></thead><tbody>'+(shown.length?shown.map(function(x){return '<tr><td>'+escapeHtmlApp(x.skpd.kode||"-")+'</td><td>'+escapeHtmlApp(x.skpd.nama)+'</td><td><span class="admin-monitoring-status-pill status-'+escapeHtmlApp(x.status.status)+'">'+labelStatusRekon(x.status.status)+'</span></td><td>'+htmlProgresRekon(x.status.status)+'</td><td>'+escapeHtmlApp(x.status.note||"-")+'</td></tr>';}).join(""):'<tr><td colspan="5" style="text-align:center;color:#64748b">Tidak ada SKPD pada status ini.</td></tr>')+'</tbody></table><button type="button" class="admin-monitoring-more" onclick="bukaLaporanMonitoring()">Lihat SKPD Lengkap <span aria-hidden="true">→</span></button>';mt.innerHTML=table;mt.style.display="";};

window.tutupLaporanMonitoring=function(){
  var overlay=document.getElementById("adminMonitoringReport");
  if(overlay)overlay.remove();
  document.body.style.overflow="";
  document.removeEventListener("keydown",window._monitoringReportEsc);
};
window.bukaLaporanMonitoring=function(){
  var rows=Array.isArray(window.adminMonitoringRows)?window.adminMonitoringRows:[];
  var period=escapeHtmlApp(periodeRekonsiliasiAktif());
  var groups=[
    {title:"SKPD Selesai Rekon",statuses:["selesai"]},
    {title:"SKPD Dalam Proses",statuses:["menunggu_verifikasi","dalam_proses","perlu_perbaikan"]},
    {title:"SKPD Belum Rekon",statuses:["belum_mulai"]}
  ];
  var statusLabel={menunggu_verifikasi:"Menunggu Verifikasi",dalam_proses:"Proses",perlu_perbaikan:"Perbaikan",selesai:"Selesai Rekon",belum_mulai:"Belum Rekon"};
  function makeTable(group){
    var list=rows.filter(function(x){return group.statuses.indexOf((x.status||{}).status||"belum_mulai")!==-1;});
    var body=list.length?list.map(function(x){
      var st=(x.status||{}).status||"belum_mulai";
      var operator=(x.status||{}).operator_name||"—";
      return '<tr><td>'+escapeHtmlApp(x.skpd.kode||"—")+'</td><td>'+escapeHtmlApp(x.skpd.nama||"—")+'</td><td><span class="monitoring-report-status status-'+escapeHtmlApp(st)+'">'+statusLabel[st]+'</span></td><td>'+htmlProgresRekon(st)+'</td><td>'+escapeHtmlApp(operator)+'</td></tr>';
    }).join(""):'<tr><td colspan="5" class="monitoring-report-empty">Tidak ada SKPD pada kelompok ini.</td></tr>';
    return '<section class="monitoring-report-section"><div class="monitoring-report-section-head"><h2>'+group.title+'</h2><span>'+list.length+' SKPD</span></div><div class="monitoring-report-table-wrap"><table><thead><tr><th>Kode SKPD</th><th>Nama SKPD</th><th>Status</th><th>Progres</th><th>Operator</th></tr></thead><tbody>'+body+'</tbody></table></div></section>';
  }
  var existing=document.getElementById("adminMonitoringReport");
  if(existing)existing.remove();
  var overlay=document.createElement("div");
  overlay.id="adminMonitoringReport";
  overlay.className="monitoring-report-overlay";
  overlay.setAttribute("role","dialog");
  overlay.setAttribute("aria-modal","true");
  overlay.setAttribute("aria-label","Laporan Monitoring Rekonsiliasi SKPD");
  overlay.innerHTML='<div class="monitoring-report-sheet"><header class="monitoring-report-toolbar"><div><span class="monitoring-report-eyebrow">SIKAYANGAN · MONITORING</span><h1>Laporan Monitoring Rekonsiliasi SKPD</h1><p>Periode: '+period+'</p></div><button type="button" class="monitoring-report-close" onclick="tutupLaporanMonitoring()" aria-label="Tutup laporan">×</button></header><div class="monitoring-report-content">'+groups.map(makeTable).join("")+'</div><footer class="monitoring-report-footer"><span>Data status diperbarui dari server saat Dashboard memuat monitoring.</span><button type="button" onclick="tutupLaporanMonitoring()">Tutup Laporan</button></footer></div>';
  overlay.addEventListener("click",function(event){if(event.target===overlay)window.tutupLaporanMonitoring();});
  document.body.appendChild(overlay);
  document.body.style.overflow="hidden";
  window._monitoringReportEsc=function(event){if(event.key==="Escape")window.tutupLaporanMonitoring();};
  document.addEventListener("keydown",window._monitoringReportEsc);
};
window.verifikasiGroupRekonsiliasi=function(groupId,decision){
 var note="";
 if(decision==="return"){note=prompt("Masukkan catatan perbaikan untuk kelompok:");if(note===null)return;if(!note.trim())return alert("Catatan perbaikan wajib diisi.");}
 else if(!confirm("Setujui hasil rekonsiliasi gabungan ini? Status berubah menjadi Disetujui · Menunggu BAR."))return;
 window.EREKON_VERIFY_GROUP_RECON(groupId,periodeRekonsiliasiAktif(),decision,note,function(){alert(decision==="approve"?"Rekonsiliasi gabungan disetujui.":"Rekonsiliasi gabungan dikembalikan untuk perbaikan.");window.muatStatusRekonsiliasi();},function(err){alert(err&&err.message||"Verifikasi kelompok gagal.");});
};
window.muatStatusKelompok=function(){
 var target=document.getElementById("groupReconciliationAdmin");if(!target)return;
 if(!window.EREKON_GET_GROUP_RECON_STATUSES){target.textContent="Layanan kelompok belum tersedia.";return;}
 target.textContent="Memuat kelompok...";
 window.EREKON_GET_GROUP_RECON_STATUSES(periodeRekonsiliasiAktif(),function(result){
  var items=result&&Array.isArray(result.items)?result.items:[];
  if(!items.length){target.innerHTML='<p style="padding:12px;color:#64748b">Belum ada kelompok aktif.</p>';return;}
  target.innerHTML=items.map(function(g){
   var status=labelStatusRekon(g.status),members=(g.members||[]).map(function(m){
    var check=m.check||{},diff=Array.isArray(check.differences)?check.differences:[];
    return '<li><b>'+escapeHtmlApp(m.skpdName)+'</b> — '+(check.check_status==="sesuai"?'Sesuai SIMDA':check.check_status==="selisih"?'Selisih: '+escapeHtmlApp(diff.join(", ")):'Belum diperiksa')+'</li>';
   }).join("");
   var actions=g.status==="menunggu_verifikasi"?'<button class="btn btn-p" onclick="verifikasiGroupRekonsiliasi('+JSON.stringify(g.id)+',\'approve\')">Setujui hasil gabungan</button> <button class="btn" onclick="verifikasiGroupRekonsiliasi('+JSON.stringify(g.id)+',\'return\')">Kembalikan</button>':"";
   var barActions=g.barStatus==="menunggu_verifikasi"?'<div style="margin-top:10px"><b>BAR gabungan:</b> '+escapeHtmlApp(g.barFileName||"PDF")+' <button class="btn" onclick="bukaDokumenBARKelompok('+JSON.stringify(g.id)+')">Lihat / Unduh BAR</button> <button class="btn btn-p" onclick="verifikasiBARKelompok('+JSON.stringify(g.id)+',\'approve\')">Sahkan BAR</button> <button class="btn" onclick="verifikasiBARKelompok('+JSON.stringify(g.id)+',\'return\')">Minta Perbaikan</button></div>':(g.barStatus==="disetujui"?'<div style="margin-top:10px"><b>BAR disahkan:</b> '+escapeHtmlApp(g.barFileName||"PDF")+' <button class="btn" onclick="bukaDokumenBARKelompok('+JSON.stringify(g.id)+')">Lihat BAR</button></div>':"");
   return '<section style="padding:14px 2px;border-bottom:1px solid #e2e8f0"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b>'+escapeHtmlApp(g.name)+'</b><div style="font-size:12px;color:#64748b">Penanggung jawab: '+escapeHtmlApp(g.operatorName)+(g.operatorClaimed?'':' · belum klaim akun')+' · '+(g.members||[]).length+' anggota</div></div><span class="admin-monitoring-status-pill status-'+escapeHtmlApp(g.status)+'">'+escapeHtmlApp(status)+'</span></div><details style="margin:10px 0"><summary>Hasil pemeriksaan anggota</summary><ul style="margin:8px 0;padding-left:22px">'+members+'</ul></details>'+(g.note?'<p style="font-size:12px;color:#b45309">'+escapeHtmlApp(g.note)+'</p>':'')+actions+barActions+'</section>';
  }).join("");
 },function(err){target.innerHTML='<p style="color:#b91c1c;padding:12px">'+escapeHtmlApp(err&&err.message||"Monitoring kelompok gagal dimuat.")+'</p>';});
};
window._adminMonitoringRefreshTimer=window._adminMonitoringRefreshTimer||null;
window._adminMonitoringLoading=window._adminMonitoringLoading||false;
window._adminMonitoringHasLoaded=window._adminMonitoringHasLoaded||false;
window._adminMonitoringLastUpdated=window._adminMonitoringLastUpdated||null;
window.updateAdminMonitoringRefreshInfo=function(message){
 var el=document.getElementById("adminMonitoringUpdatedAt");
 if(!el)return;
 if(message){el.textContent=message;return;}
 el.textContent=window._adminMonitoringLastUpdated?"Diperbarui "+window._adminMonitoringLastUpdated.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"Memuat data terbaru...";
};
window.mulaiAutoRefreshMonitoringDashboard=function(){
 if(window._adminMonitoringRefreshTimer)return;
 window._adminMonitoringRefreshTimer=setInterval(function(){
  if(!document.querySelector(".admin-monitoring-card")){
   clearInterval(window._adminMonitoringRefreshTimer);window._adminMonitoringRefreshTimer=null;return;
  }
  if(document.visibilityState==="visible"&&!window._adminMonitoringLoading)window.muatStatusRekonsiliasi();
 },15000);
 if(!window._adminMonitoringVisibilityBound){
  document.addEventListener("visibilitychange",function(){
   if(document.visibilityState==="visible"&&document.querySelector(".admin-monitoring-card")&&!window._adminMonitoringLoading)window.muatStatusRekonsiliasi();
  });
  window._adminMonitoringVisibilityBound=true;
 }
};
window.muatStatusRekonsiliasi=function(){
  var dashboardSummary=document.getElementById("monitoringSummary");
  var dashboardAdmin=!!(dashboardSummary&&dashboardSummary.closest(".admin-monitoring-card"));
  if(dashboardAdmin)window.mulaiAutoRefreshMonitoringDashboard();
  if(window._adminMonitoringLoading)return;
  if(!window.EREKON_GET_RECON_STATUSES)return;
  window._adminMonitoringLoading=true;
  if(dashboardAdmin&&window._adminMonitoringHasLoaded)window.updateAdminMonitoringRefreshInfo("Memperbarui data...");

  var period=periodeRekonsiliasiAktif();
  window.muatStatusKelompok();
  window.EREKON_GET_RECON_STATUSES(period,function(data){
    window._adminMonitoringLoading=false;
    window._adminMonitoringHasLoaded=true;
    window._adminMonitoringLastUpdated=new Date();

    var map={};(data.statuses||[]).forEach(function(x){map[String(x.skpd_id)]=x;});
    var rows=(data.skpd||[]).map(function(sk){return {skpd:sk,status:map[String(sk.id)]||{status:"belum_mulai"}};});
    window.adminMonitoringRows=rows;
    var renderKey=period+"|"+JSON.stringify(rows);
    var currentSummary=document.getElementById("monitoringSummary");
    if(dashboardAdmin&&currentSummary&&currentSummary.querySelector(".admin-monitoring-metrics")&&window._adminMonitoringRenderKey===renderKey){
      window.updateAdminMonitoringRefreshInfo();
      return;
    }
    window._adminMonitoringRenderKey=renderKey;
    var counts={belum_mulai:0,dalam_proses:0,menunggu_verifikasi:0,disetujui_menunggu_bar:0,menunggu_verifikasi_bar:0,selesai:0,perlu_perbaikan:0};
    rows.forEach(function(x){counts[x.status.status]=(counts[x.status.status]||0)+1;});
    var sum=document.getElementById("monitoringSummary");
    if(sum){var pct=rows.length?counts.selesai/rows.length*100:0;var pctLabel=new Intl.NumberFormat("id-ID",{minimumFractionDigits:1,maximumFractionDigits:1}).format(pct);var totalProses=counts.dalam_proses+counts.menunggu_verifikasi+counts.disetujui_menunggu_bar+counts.menunggu_verifikasi_bar+counts.perlu_perbaikan;var metrics=[["TOTAL SKPD",rows.length,"blue","all"],["SELESAI",counts.selesai,"green","selesai"],["PROSES",totalProses,"amber","proses"],["BELUM",counts.belum_mulai,"muted","belum_mulai"]];var dashboardAdmin=!!sum.closest(".admin-monitoring-card");if(dashboardAdmin){var periodText=escapeHtmlApp(period);sum.className="dashboard-monitoring-summary admin-monitoring-layout";sum.innerHTML='<section class="admin-monitoring-overview"><div class="admin-monitoring-brand"><span class="admin-monitoring-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V5h16v15M8 9h8M8 13h5M8 17h8M3 20h18M9 5V3h6v2"/></svg></span><div><h3>Monitoring<br>Rekonsiliasi SKPD</h3><span class="admin-monitoring-period">Periode: '+periodText+'</span></div></div><div class="admin-monitoring-completion"><strong>'+pctLabel+'%</strong><span>Selesai</span></div><small class="admin-monitoring-subtitle">Persentase SKPD yang telah selesai rekon</small><div class="admin-monitoring-toolbar"><span id="adminMonitoringUpdatedAt"></span><button type="button" class="admin-monitoring-refresh" onclick="muatStatusRekonsiliasi()" title="Perbarui data monitoring"><span aria-hidden="true">↻</span> Perbarui</button></div></section><section class="admin-monitoring-data"><div class="monitoring-metrics admin-monitoring-metrics">'+metrics.map(function(x){var icons={blue:'<svg viewBox="0 0 24 24" class="metric-icon-building" viewBox="0 0 24 24"><path d="M2 9 12 2l10 7v2H2zM5 11h3v9H5zM10.5 11h3v9h-3zM16 11h3v9h-3zM3 20h18v2H3z"/></svg>',green:'<svg viewBox="0 0 24 24" class="metric-icon-check"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7 12 3.2 3.2L17.5 8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',purple:'<svg viewBox="0 0 24 24" class="metric-icon-process"><path d="M12 3a9 9 0 0 1 8.5 6h-3A6.2 6.2 0 0 0 12 6a6 6 0 0 0-5.2 3H10l-4 4-4-4h2A9 9 0 0 1 12 3zm0 18a9 9 0 0 1-8.5-6h3A6.2 6.2 0 0 0 12 18a6 6 0 0 0 5.2-3H14l4-4 4 4h-2A9 9 0 0 1 12 21z"/></svg>',amber:'<svg viewBox="0 0 24 24" class="metric-icon-clock"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 6v6l4 2" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',red:'<svg viewBox="0 0 24 24" class="metric-icon-wrench"><path d="M21.2 6.1a6.4 6.4 0 0 1-8.5 8.5L6 21.3a2.3 2.3 0 0 1-3.3-3.3l6.7-6.7a6.4 6.4 0 0 1 8.5-8.5l-4 4 3.3 3.3z"/></svg>',muted:'<svg viewBox="0 0 24 24" class="metric-icon-pause"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M8.5 7.5h2.7v9H8.5zm4.3 0h2.7v9h-2.7z" fill="#fff"/></svg>'};return '<button type="button" class="monitoring-metric '+x[2]+' admin-monitoring-filter'+(window.adminMonitoringFilter===x[3]?' is-active':'')+'" data-status="'+x[3]+'" onclick="filterAdminMonitoringStatus(\''+x[3]+'\')"><span class="monitoring-metric-icon">'+icons[x[2]]+'</span><span class="monitoring-metric-content"><span class="k-label">'+x[0]+'</span><span class="k-value">'+rpMutasi(x[1],0)+'</span></span></button>';}).join("")+'</div></section>';}}
    var dashboardTable=!!document.querySelector(".admin-monitoring-card");window.adminMonitoringRows=rows;if(dashboardTable){window.renderAdminMonitoringTable();window.updateAdminMonitoringRefreshInfo();}var visibleRows=dashboardTable?[]:rows;var table='<table><thead><tr><th>Kode</th><th>Nama SKPD</th><th>Status</th><th>Catatan</th><th>Waktu</th><th>Aksi</th></tr></thead><tbody>'+visibleRows.map(function(x){var st=x.status||{};var hasBar=!!st.bar_object_path;var barTime=st.bar_verified_at||st.bar_uploaded_at;var sid=JSON.stringify(String(x.skpd.id)),pid=JSON.stringify(period);return '<tr><td>'+escapeHtmlApp(x.skpd.kode||"-")+'</td><td>'+escapeHtmlApp(x.skpd.nama)+'</td><td><span class="admin-monitoring-status-pill status-'+escapeHtmlApp(st.status||"belum_mulai")+'">'+labelStatusRekon(st.status)+'</span></td><td>'+escapeHtmlApp(st.note||"-")+'</td><td>'+(barTime?escapeHtmlApp(new Date(barTime).toLocaleString("id-ID")):"—")+'</td><td>'+(hasBar?'<button class="btn" onclick=\'bukaDokumenBAR('+sid+','+pid+')\'>Lihat / Unduh BAR</button>':"—")+'</td></tr>';}).join("")+'</tbody></table>';
    var mt=document.getElementById("monitoringTable");if(mt&&!dashboardTable){mt.innerHTML=table;mt.style.display="";}
    var vt=document.getElementById("verifikasiTable");
    if(vt){
      var pending=rows.filter(function(x){return x.status.status==="menunggu_verifikasi";});
      var pendingBars=rows.filter(function(x){return x.status.status==="menunggu_verifikasi_bar";});
      var reconHtml=pending.map(function(x){
        var sid=JSON.stringify(String(x.skpd.id)),pid=JSON.stringify(period);
        return `<tr><td><b>${escapeHtmlApp(x.skpd.nama)}</b><br><small>${escapeHtmlApp(x.skpd.kode||"")}</small></td><td>Hasil rekon</td><td>${escapeHtmlApp(x.status.submitted_at?new Date(x.status.submitted_at).toLocaleString("id-ID"):"-")}</td><td><button class="btn btn-p" onclick='verifikasiRekonsiliasi(${sid},${pid},"approve")'>Setujui hasil</button> <button class="btn" onclick='verifikasiRekonsiliasi(${sid},${pid},"return")'>Kembalikan</button></td></tr>`;
      }).join("");
      var barHtml=pendingBars.map(function(x){
        var sid=JSON.stringify(String(x.skpd.id)),pid=JSON.stringify(period);
        return `<tr><td><b>${escapeHtmlApp(x.skpd.nama)}</b><br><small>${escapeHtmlApp(x.skpd.kode||"")}</small></td><td><b>Berita Acara Rekonsiliasi</b><br><small>${escapeHtmlApp(x.status.bar_file_name||"PDF")}</small></td><td>${escapeHtmlApp(x.status.bar_uploaded_at?new Date(x.status.bar_uploaded_at).toLocaleString("id-ID"):"-")}</td><td><button class="btn" onclick='bukaDokumenBAR(${sid},${pid})'>Lihat / Unduh BAR</button> <button class="btn btn-p" onclick='verifikasiBAR(${sid},${pid},"approve")'>Sahkan BAR</button> <button class="btn" onclick='verifikasiBAR(${sid},${pid},"return")'>Minta Perbaikan</button></td></tr>`;
      }).join("");
            var allRows=reconHtml+barHtml;
      var pendingTable=allRows?'<table><thead><tr><th>SKPD</th><th>Dokumen / Tahap</th><th>Waktu</th><th>Tindakan</th></tr></thead><tbody>'+allRows+'</tbody></table>':'<p style="padding:14px;color:#64748b">Tidak ada verifikasi yang menunggu saat ini.</p>';
      vt.innerHTML=pendingTable;
    }
  },function(err){
    window._adminMonitoringLoading=false;
    var m=escapeHtmlApp(err&&err.message||"Monitoring gagal dimuat.");
    var dashboardCard=document.querySelector(".admin-monitoring-card");
    if(dashboardCard&&dashboardCard.querySelector('.admin-monitoring-metrics')){
      window.updateAdminMonitoringRefreshInfo("Gagal memperbarui · data terakhir tetap ditampilkan");
      return;
    }
    ["monitoringTable","verifikasiTable"].forEach(function(id){var el=document.getElementById(id);if(el)el.innerHTML='<p style="color:#b91c1c;padding:12px">'+m+'</p>';});
    var sum=document.getElementById("monitoringSummary");if(sum)sum.innerHTML='<p style="color:#b91c1c;padding:12px">'+m+'</p>';
  });
};
function htmlOperatorBarSection(data){
 var status=data&&data.status||"",barStatus=data&&data.bar_status||"belum_diunggah";
 var viewBar=data&&data.bar_object_path?'<button type="button" class="btn" onclick="bukaDokumenBAR(db.id.skpd,periodeRekonsiliasiAktif())">Lihat / Unduh PDF BAR</button>':"";
 if(status==="disetujui_menunggu_bar"){
  if(barStatus==="menunggu_verifikasi")return '<div class="operator-bar-upload"><b>Berita Acara Rekonsiliasi</b><p>BAR sudah diunggah dan sedang menunggu verifikasi Admin.</p><small>'+escapeHtmlApp(data.bar_file_name||"Dokumen PDF")+'</small>'+viewBar+'</div>';
  var note=barStatus==="perlu_perbaikan"?(data.bar_note||data.note||"Dokumen perlu diperbaiki."):"Unggah BAR lengkap yang sudah ditandatangani kedua pihak.";
  return '<div class="operator-bar-upload"><b>Unggah Berita Acara Rekonsiliasi</b><p>'+escapeHtmlApp(note)+'</p>'+viewBar+'<label class="btn btn-p" for="operatorBarFile">Pilih PDF BAR</label><input id="operatorBarFile" type="file" accept="application/pdf,.pdf" style="display:none" onchange="unggahBarRekon(this)"><small>1 SKPD · 1 PDF · Maksimal 50 MB</small></div>';
 }
 if(status==="menunggu_verifikasi_bar")return '<div class="operator-bar-upload"><b>BAR Menunggu Verifikasi Admin</b><p>'+escapeHtmlApp(data.bar_file_name||"Dokumen BAR")+'</p>'+viewBar+'</div>';
 if(status==="selesai")return '<div class="operator-bar-upload"><b>BAR telah disahkan</b><p>'+escapeHtmlApp(data.bar_file_name||"Dokumen BAR")+' · Rekon selesai.</p>'+viewBar+'</div>';
 return "";
}
window.unggahBarRekon=function(input){
 var file=input&&input.files&&input.files[0];if(!file)return;
 if(file.type!=="application/pdf"&&!String(file.name||"").toLowerCase().endsWith(".pdf")){alert("File BAR harus berformat PDF (.pdf).");input.value="";return;}
 if(file.size>52428800){alert("Ukuran PDF maksimal 50 MB.");input.value="";return;}
 var skpdId=String(db.id.skpd||""),period=periodeRekonsiliasiAktif();
 if(!confirm("Unggah "+file.name+" sebagai BAR untuk SKPD ini dan periode "+period+"?")){input.value="";return;}
 input.disabled=true;window.EREKON_UPLOAD_BAR(file,skpdId,period,function(){alert("BAR berhasil diunggah dan menunggu verifikasi Admin.");window.muatDashboardMonitoringOperator();},function(err){alert(err&&err.message||"Unggah BAR gagal.");input.disabled=false;input.value="";});
};
window.muatDashboardMonitoringOperator=function(){
  var el=document.getElementById("monitoringSummary");
  if(!el)return;
  var skpd=db.skpd.find(function(x){return String(x.id)===String(db.id.skpd);})||db.skpd[0];
  if(!skpd){el.innerHTML='<p style="color:#64748b;font-size:12px">SKPD belum dipilih.</p>';return;}
  if(!window.EREKON_GET_MY_RECON_STATUS){el.innerHTML='<p style="color:#64748b;font-size:12px">Status rekonsiliasi belum dapat dimuat.</p>';return;}
  el.innerHTML='<div class="operator-monitoring-loading">Memuat status rekonsiliasi SKPD...</div>';
  window.EREKON_GET_MY_RECON_STATUS(String(skpd.id),periodeRekonsiliasiAktif(),function(data){
    var status=data&&data.status||"belum_mulai";
    var labels={belum_mulai:"Belum Rekon",dalam_proses:"Dalam Proses",menunggu_verifikasi:"Menunggu Verifikasi",disetujui_menunggu_bar:"Disetujui – Menunggu BAR",menunggu_verifikasi_bar:"Menunggu Verifikasi BAR",selesai:"Selesai Rekon",perlu_perbaikan:"Perlu Perbaikan"};
    var colors={belum_mulai:"muted",dalam_proses:"blue",menunggu_verifikasi:"amber",disetujui_menunggu_bar:"amber",menunggu_verifikasi_bar:"purple",selesai:"green",perlu_perbaikan:"red"};
    var submitted=data&&data.submitted_at?new Date(data.submitted_at).toLocaleString("id-ID"):"Belum diajukan";
    var verified=data&&data.verified_at?new Date(data.verified_at).toLocaleString("id-ID"):"-";
    var note=data&&data.note?escapeHtmlApp(data.note):"Tidak ada catatan.";
    el.innerHTML='<div class="operator-monitoring-status"><div class="operator-monitoring-main"><span class="operator-monitoring-label"><span class="operator-monitoring-icon status" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20V5l8-3 8 3v15M8 20v-5h8v5M8 8h.01M16 8h.01"/></svg></span>STATUS SKPD</span><strong class="operator-status-pill '+(colors[status]||"muted")+'">'+escapeHtmlApp(labels[status]||"Belum")+'</strong><span class="operator-monitoring-name">'+escapeHtmlApp(data&&data.skpd&&data.skpd.nama||skpd.nama)+'</span></div><div class="operator-monitoring-meta"><div><small><span class="operator-monitoring-icon calendar" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg></span>Pengajuan</small><b>'+escapeHtmlApp(submitted)+'</b></div><div><small><span class="operator-monitoring-icon verify" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6l8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg></span>Verifikasi</small><b>'+escapeHtmlApp(verified)+'</b></div></div><div class="operator-monitoring-note"><small><span class="operator-monitoring-icon note" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 10h8M8 14h5"/></svg></span>Catatan Administrator</small><p>'+note+'</p></div></div>';
    el.insertAdjacentHTML('beforeend',htmlOperatorBarSection(data));
  },function(err){
    el.innerHTML='<p style="color:#b91c1c;font-size:12px;padding:8px 2px">'+escapeHtmlApp(err&&err.message||"Status rekonsiliasi gagal dimuat.")+'</p>';
  });
};
window.bukaDokumenBAR=function(id,period){var tab=window.open("about:blank","_blank");if(!tab){alert("Izinkan pop-up untuk membuka dokumen BAR.");return;}window.EREKON_GET_BAR_URL(id,period,function(data){tab.location.href=data.signedUrl;},function(err){tab.close();alert(err&&err.message||"Dokumen BAR gagal dibuka.");});};
window.verifikasiBAR=function(id,period,decision){var note="";if(decision==="return"){note=prompt("Masukkan catatan perbaikan dokumen BAR:");if(note===null)return;if(!note.trim())return alert("Catatan perbaikan wajib diisi.");}else if(!confirm("Sahkan BAR ini? SKPD akan berstatus Selesai Rekon."))return;window.EREKON_VERIFY_BAR(id,period,decision,note,function(){alert(decision==="approve"?"BAR disahkan. SKPD dinyatakan Selesai Rekon.":"BAR dikembalikan untuk diperbaiki.");muatStatusRekonsiliasi();},function(err){alert(err&&err.message||"Verifikasi BAR gagal.");});};
window.verifikasiRekonsiliasi=function(id,period,decision){
  var note="";if(decision==="return"){note=prompt("Masukkan catatan perbaikan:");if(note===null)return;if(!note.trim())return alert("Catatan perbaikan wajib diisi.");}
  else if(!confirm("Setujui hasil rekonsiliasi ini? Status berubah menjadi Disetujui – Menunggu BAR. SKPD belum dinyatakan selesai."))return;
  window.EREKON_VERIFY_RECON(id,period,decision,note,function(){alert(decision==="approve"?"Rekonsiliasi disetujui.":"Rekonsiliasi dikembalikan.");muatStatusRekonsiliasi();},function(err){alert(err&&err.message||"Verifikasi gagal.");});
};
window.muatAuditAktivitas=function(){
  var target=document.getElementById("auditTable");if(!target||!window.EREKON_GET_AUDIT_LOG)return;
  target.textContent="Memuat audit aktivitas...";
  window.EREKON_GET_AUDIT_LOG(200,function(rows){rows=Array.isArray(rows)?rows:[];target.innerHTML=rows.length?'<table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th><th>Modul</th><th>Detail</th></tr></thead><tbody>'+rows.map(function(x){return '<tr><td>'+escapeHtmlApp(x.at?new Date(x.at).toLocaleString("id-ID"):"-")+'</td><td><b>'+escapeHtmlApp(x.name||"Tidak dikenal")+'</b><br><small>'+escapeHtmlApp(x.username||"-")+'</small></td><td>'+escapeHtmlApp(x.action||"-")+'</td><td>'+escapeHtmlApp(x.module||"-")+'</td><td>'+escapeHtmlApp(x.detail||"-")+'</td></tr>';}).join("")+'</tbody></table>':'<p style="padding:14px;color:#64748b">Belum ada catatan aktivitas.</p>';},function(err){target.innerHTML='<p style="color:#b91c1c;padding:12px">'+escapeHtmlApp(err&&err.message||"Audit gagal dimuat.")+'</p>';});
};

window.bukaNotifikasiSKPD=function(skpdId,role,action){
  var panel=document.getElementById('notificationPanel');if(panel)panel.hidden=true;
  if(role==='admin')go('monitoring');
  else go('saldo_akhir');
  if(skpdId)window.gantiSkpdAktif(skpdId);
};
window.muatNotifikasi=function(){
  var list=document.getElementById("notificationList"),count=document.getElementById("notificationCount");
  if(!list)return;
  var user=window.EREKON_CURRENT_USER||{},period=periodeRekonsiliasiAktif();
  list.innerHTML='<p class="notification-empty">Memuat notifikasi...</p>';
  function show(items){
    items=items||[];
    var panel=document.getElementById("notificationPanel");
    if(panel&&!panel.hidden&&window.EREKON_MARK_NOTIFICATIONS_READ){
      var ids=items.filter(function(n){return n.id&&!n.isRead;}).map(function(n){return n.id;});
      if(ids.length){
        window.EREKON_MARK_NOTIFICATIONS_READ(ids,function(){
          items.forEach(function(n){n.isRead=true;});
          if(count){count.hidden=true;count.textContent="0";}
        },function(err){console.warn("Status baca notifikasi belum tersimpan:",err);});
      }
    }
    var unread=items.filter(function(n){return !n.isRead;}).length;
    if(count){count.textContent=unread?String(unread):"0";count.hidden=!unread;}
    list.innerHTML=items.length?items.map(function(n){
      var clickable=!!n.skpdId;
      return '<article class="notification-item '+escapeHtmlApp(n.kind||"info")+(clickable?' notification-clickable"':'"')+
        (clickable?' role="button" tabindex="0" onclick="bukaNotifikasiSKPD(\''+escapeHtmlApp(n.skpdId)+'\',\''+escapeHtmlApp(user.role)+'\',\''+escapeHtmlApp(n.action)+'\')"':'')+
        '<b>'+escapeHtmlApp(n.title||"Notifikasi")+'</b>'+escapeHtmlApp(n.message||"")+
        (n.note?'<div style="margin-top:6px;padding:8px;background:#fff7ed;border-radius:7px"><strong>Catatan Admin:</strong> '+escapeHtmlApp(n.note)+'</div>':'')+
        '<small>'+escapeHtmlApp(n.when?new Date(n.when).toLocaleString("id-ID"):period)+'</small></article>';
    }).join(""):'<p class="notification-empty">Belum ada notifikasi.</p>';
  }
  if(user.role==="admin"){
    if(!window.EREKON_GET_RECON_NOTIFICATIONS){show([]);return;}
    window.EREKON_GET_RECON_NOTIFICATIONS(150,show,function(err){
      list.innerHTML='<p class="notification-empty">'+escapeHtmlApp(err&&err.message||"Notifikasi gagal dimuat.")+'</p>';
    });
  }else{
    if(!window.EREKON_GET_MY_RECON_STATUSES){show([]);return;}
    window.EREKON_GET_MY_RECON_STATUSES(period,function(items){show(items||[]);},function(err){
      list.innerHTML='<p class="notification-empty">'+escapeHtmlApp(err&&err.message||"Notifikasi gagal dimuat.")+'</p>';
    });
  }
};
function vOperatorMonitoring() {
 return '<div class="operator-monitoring-page"><div class="operator-monitoring-intro"><div><h2>Monitoring Rekonsiliasi</h2><p>Pantau status SKPD dan kelompok gabungan yang menjadi tanggung jawab atau dapat Anda bantu.</p></div><span class="bdg">'+escapeHtmlApp(periodeRekonsiliasiAktif())+'</span></div><div id="operatorMonitoringSummary" class="operator-monitoring-summary"></div><div class="card"><div class="ch"><h2>Rekonsiliasi Gabungan</h2><button class="btn" type="button" onclick="muatOperatorMonitoring()">Muat Ulang</button></div><div id="operatorGroupMonitoring">Memuat kelompok...</div></div><div class="card"><div class="ch"><h2>Daftar SKPD</h2><button class="btn" type="button" onclick="muatOperatorMonitoring()">Muat Ulang</button></div><div id="operatorMonitoringFilters" class="operator-monitoring-filters"></div><div id="operatorMonitoringList" class="operator-monitoring-list">Memuat daftar SKPD...</div></div></div>';
}
window.operatorMonitoringRows=[];window.operatorMonitoringFilter="semua";
function kelompokStatusMonitoring(status){if(status==="belum_mulai")return "belum";if(status==="perlu_perbaikan")return "perbaikan";if(status==="selesai")return "selesai";return "proses";}
function labelStatusMonitoringOperator(status){return ({belum_mulai:"Belum Mulai",dalam_proses:"Dalam Proses",perlu_perbaikan:"Perlu Perbaikan",menunggu_verifikasi:"Menunggu Verifikasi",disetujui_menunggu_bar:"Disetujui · Menunggu BAR",menunggu_verifikasi_bar:"Menunggu Verifikasi BAR",selesai:"Selesai"})[status]||"Dalam Proses";}
window.filterOperatorMonitoring=function(value){window.operatorMonitoringFilter=value;renderOperatorMonitoring();};
function renderOperatorMonitoring(){
 var rows=window.operatorMonitoringRows||[],summary=document.getElementById("operatorMonitoringSummary"),filters=document.getElementById("operatorMonitoringFilters"),list=document.getElementById("operatorMonitoringList");if(!summary||!filters||!list)return;
 var counts={semua:rows.length,belum:0,proses:0,perbaikan:0,selesai:0};rows.forEach(function(x){counts[kelompokStatusMonitoring(x.status)]++;});
 var names={semua:"Semua SKPD",belum:"Belum Mulai",proses:"Dalam Proses",perbaikan:"Perlu Perbaikan",selesai:"Selesai"};
 summary.innerHTML='<div class="operator-monitoring-total"><span>Total SKPD Dikelola</span><strong>'+counts.semua+'</strong><small>SKPD dalam tanggung jawab Anda</small></div>'+[["belum","muted"],["proses","blue"],["perbaikan","amber"],["selesai","green"]].map(function(x){return '<button type="button" class="operator-monitoring-stat '+x[1]+'" data-filter="'+x[0]+'"><span>'+names[x[0]]+'</span><strong>'+counts[x[0]]+'</strong></button>';}).join("");
 filters.innerHTML=["semua","belum","proses","perbaikan","selesai"].map(function(k){return '<button type="button" class="operator-monitoring-filter '+(window.operatorMonitoringFilter===k?"active":"")+'" data-filter="'+k+'">'+names[k]+' <span>'+counts[k]+'</span></button>';}).join("");
 [summary,filters].forEach(function(box){box.querySelectorAll("[data-filter]").forEach(function(btn){btn.onclick=function(){window.filterOperatorMonitoring(btn.getAttribute("data-filter"));};});});
 var visible=rows.filter(function(x){return window.operatorMonitoringFilter==="semua"||kelompokStatusMonitoring(x.status)===window.operatorMonitoringFilter;});
 if(!visible.length){list.innerHTML='<div class="operator-monitoring-empty">Tidak ada SKPD pada kelompok status ini.</div>';return;}
 list.innerHTML=visible.map(function(x){var hasBar=!!x.hasBar,cls=kelompokStatusMonitoring(x.status),doc=hasBar?'<div class="operator-monitoring-doc"><span class="operator-monitoring-doc-icon">PDF</span><div><b>'+escapeHtmlApp(x.bar_file_name||"Dokumen BAR.pdf")+'</b><small>'+escapeHtmlApp(x.bar_uploaded_at?new Date(x.bar_uploaded_at).toLocaleString("id-ID"):"Tanggal unggah tidak tersedia")+'</small></div><button type="button" class="btn btn-p" data-preview="1" data-skpd="'+escapeHtmlApp(x.skpd.id)+'" data-period="'+escapeHtmlApp(x.period)+'">Preview BAR</button></div>':'<div class="operator-monitoring-no-doc">Dokumen BAR belum diunggah.</div>';var note=x.bar_note||x.note||"";return '<article class="operator-monitoring-row"><div class="operator-monitoring-row-head"><div><b>'+escapeHtmlApp(x.skpd.nama||"-")+'</b><small>'+escapeHtmlApp(x.skpd.kode||"")+'</small></div><span class="operator-monitoring-status '+cls+'">'+escapeHtmlApp(labelStatusMonitoringOperator(x.status))+'</span></div><div class="operator-monitoring-progress-head"><span>Progres rekonsiliasi</span><b>'+Number(x.progress||0)+'%</b></div><div class="operator-monitoring-progress"><i style="width:'+Math.max(0,Math.min(100,Number(x.progress||0)))+'%"></i></div><div class="operator-monitoring-meta"><span>Pengajuan: '+escapeHtmlApp(x.submitted_at?new Date(x.submitted_at).toLocaleDateString("id-ID"):"Belum diajukan")+'</span><span>BAR: '+(hasBar?'<b class="has-doc">Sudah diunggah</b>':"Belum diunggah")+'</span></div>'+doc+(note?'<div class="operator-monitoring-note"><b>Catatan:</b> '+escapeHtmlApp(note)+'</div>':"")+"</article>";}).join("");
 list.querySelectorAll("[data-preview]").forEach(function(btn){btn.onclick=function(){window.bukaDokumenBAR(btn.getAttribute("data-skpd"),btn.getAttribute("data-period"));};});
}
window.operatorGroupMonitoringItems=[];
window.bukaDokumenBARKelompok=function(groupId){
 var tab=window.open("about:blank","_blank");if(!tab){alert("Izinkan pop-up untuk membuka dokumen BAR.");return;}
 window.EREKON_GET_GROUP_BAR_URL(groupId,periodeRekonsiliasiAktif(),function(data){tab.location.href=data.signedUrl;},function(err){tab.close();alert(err&&err.message||"BAR gabungan gagal dibuka.");});
};
window.unggahBarKelompok=function(input,groupId){
 var file=input&&input.files&&input.files[0];if(!file)return;
 if(file.type!=="application/pdf"&&!String(file.name||"").toLowerCase().endsWith(".pdf")){alert("File BAR harus PDF.");input.value="";return;}
 if(file.size>=50000000){alert("Ukuran BAR gabungan harus kurang dari 50 MB.");input.value="";return;}
 if(!confirm("Unggah "+file.name+" sebagai BAR gabungan untuk kelompok ini?")){input.value="";return;}
 input.disabled=true;
 window.EREKON_UPLOAD_GROUP_BAR(file,groupId,periodeRekonsiliasiAktif(),function(){alert("BAR gabungan berhasil diunggah dan menunggu verifikasi Admin.");window.muatOperatorMonitoring();},function(err){alert(err&&err.message||"Unggah BAR gabungan gagal.");input.disabled=false;input.value="";});
};
window.verifikasiBARKelompok=function(groupId,decision){
 var note="";
 if(decision==="return"){note=prompt("Masukkan catatan perbaikan BAR gabungan:");if(note===null)return;if(!note.trim())return alert("Catatan perbaikan wajib diisi.");}
 else if(!confirm("Sahkan BAR gabungan ini? Kelompok akan berstatus Selesai Rekon."))return;
 window.EREKON_VERIFY_GROUP_BAR(groupId,periodeRekonsiliasiAktif(),decision,note,function(){alert(decision==="approve"?"BAR gabungan disahkan. Kelompok dinyatakan Selesai Rekon.":"BAR gabungan dikembalikan untuk diperbaiki.");window.muatStatusRekonsiliasi();},function(err){alert(err&&err.message||"Verifikasi BAR gabungan gagal.");});
};
window.ajukanRekonsiliasiKelompok=function(groupId){
 if(!confirm("Ajukan rekonsiliasi gabungan untuk kelompok ini? Seluruh anggota harus sesuai dengan SIMDA."))return;
 if(!window.EREKON_SUBMIT_GROUP_RECON)return alert("Layanan pengajuan kelompok belum tersedia.");
 window.EREKON_SUBMIT_GROUP_RECON(groupId,periodeRekonsiliasiAktif(),function(result){
  alert("Pemeriksaan gabungan berhasil. "+(result.checkedMembers||0)+" anggota sesuai SIMDA dan pengajuan menunggu verifikasi Admin.");
  window.muatOperatorMonitoring();
 },function(err){alert(err&&err.message||"Pengajuan gabungan belum dapat dilakukan.");window.muatOperatorMonitoring();});
};
window.renderOperatorGroupMonitoring=function(){
 var target=document.getElementById("operatorGroupMonitoring");if(!target)return;
 var items=window.operatorGroupMonitoringItems||[];
 if(!items.length){target.innerHTML='<p style="padding:12px;color:#64748b">Tidak ada kelompok gabungan yang menjadi tanggung jawab atau dapat Anda bantu.</p>';return;}
 var labels={belum_mulai:"Belum Mulai",dalam_proses:"Dalam Proses",perlu_perbaikan:"Perlu Perbaikan",menunggu_verifikasi:"Menunggu Verifikasi",disetujui_menunggu_bar:"Disetujui · Menunggu BAR",menunggu_verifikasi_bar:"Menunggu Verifikasi BAR",selesai:"Selesai"};
 target.innerHTML=items.map(function(g){
  var members=(g.members||[]).map(function(m){return '<li>'+escapeHtmlApp(m.name)+(m.canAssist?' <small style="color:#0f766e">· dapat membantu</small>':'')+'</li>';}).join("");
  var action=g.isOwner&&["belum_mulai","dalam_proses","perlu_perbaikan"].includes(g.status)?'<button type="button" class="btn btn-p" onclick="ajukanRekonsiliasiKelompok('+JSON.stringify(g.id)+')">Ajukan Rekonsiliasi Gabungan</button>':"";
  var barAction="";
  if(g.isOwner&&(g.status==="disetujui_menunggu_bar"||g.status==="selesai")){
   if(g.barStatus==="menunggu_verifikasi")barAction='<div style="margin-top:10px"><b>BAR menunggu verifikasi Admin.</b> <button class="btn" onclick="bukaDokumenBARKelompok('+JSON.stringify(g.id)+')">Preview BAR</button></div>';
   else if(g.barStatus==="disetujui")barAction='<div style="margin-top:10px"><b>BAR telah disahkan.</b> <button class="btn" onclick="bukaDokumenBARKelompok('+JSON.stringify(g.id)+')">Lihat BAR</button></div>';
   else if(g.status==="disetujui_menunggu_bar")barAction='<div style="margin-top:10px"><label class="btn btn-p" style="cursor:pointer">Unggah BAR Gabungan<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="unggahBarKelompok(this,'+JSON.stringify(g.id)+')"></label><small style="display:block;margin-top:5px;color:#64748b">1 kelompok · 1 PDF · kurang dari 50 MB · sudah ditandatangani kedua pihak</small>'+(g.barNote?'<p style="color:#b45309">'+escapeHtmlApp(g.barNote)+'</p>':'')+'</div>';
  }
  return '<article style="padding:14px 2px;border-bottom:1px solid #e2e8f0"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>'+escapeHtmlApp(g.name)+'</b><div style="font-size:12px;color:#64748b">'+(g.isOwner?'Penanggung jawab kelompok':'Operator pembantu')+' · '+(g.members||[]).length+' anggota</div></div><span class="operator-monitoring-status '+kelompokStatusMonitoring(g.status)+'">'+escapeHtmlApp(labels[g.status]||"Belum Mulai")+'</span></div><details style="margin:8px 0"><summary>Daftar anggota SKPD</summary><ul style="margin:8px 0;padding-left:22px">'+members+'</ul></details>'+action+barAction+'</article>';
 }).join("");
};
window.muatOperatorMonitoring=function(){
 var list=document.getElementById("operatorMonitoringList");if(!list)return;
 if(window.EREKON_GET_MY_GROUP_RECON_STATUSES){window.EREKON_GET_MY_GROUP_RECON_STATUSES(periodeRekonsiliasiAktif(),function(result){window.operatorGroupMonitoringItems=result&&Array.isArray(result.items)?result.items:[];window.renderOperatorGroupMonitoring();},function(error){var box=document.getElementById("operatorGroupMonitoring");if(box)box.textContent=error&&error.message||"Kelompok gagal dimuat.";});}
 if(!window.EREKON_GET_ASSIGNED_RECON_MONITORING){list.textContent="Layanan Monitoring belum tersedia.";return;}
 list.textContent="Memuat daftar SKPD...";
 window.EREKON_GET_ASSIGNED_RECON_MONITORING(periodeRekonsiliasiAktif(),function(result){window.operatorMonitoringRows=result&&Array.isArray(result.items)?result.items:[];renderOperatorMonitoring();},function(error){list.textContent=error&&error.message||"Monitoring gagal dimuat.";});
};

function vDash() {
  var s = db.skpd.find(function(x){ return String(x.id)===String(db.id.skpd); }) || db.skpd[0] || { ka:'', kaNip:'', pb:'', pbNip:'' };
  var rekaps={};
  AKUN.forEach(function(a){rekaps[a.k]=rekap(a.k);});
  var kategoriDashboard=[
    {id:'tetap',nama:'ASET TETAP',catatan:'Akumulasi KIB A sampai KIB F',keys:['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f']},
    {id:'lainnya',nama:'ASET LAINNYA',catatan:'Aset Rusak Berat, ATB, dan Aset Dimanfaatkan Pihak Lain',keys:['aset_rb','aset_tb','aset_mp']},
    {id:'persediaan',nama:'PERSEDIAAN',catatan:'Akumulasi saldo akhir Persediaan',keys:['persediaan']}
  ];
  if(!kategoriDashboard.some(function(x){return x.id===dashboardAssetMode;}))dashboardAssetMode='tetap';
  var kategori=kategoriDashboard.find(function(x){return x.id===dashboardAssetMode;});
  var totalAkhir=0,totalAwal=0,totalTambah=0,totalKurang=0,totalSimda=0;
  var simdaTersedia=0;
  kategori.keys.forEach(function(k){
    var r=rekaps[k], nilaiSimda=saldoSimda(k);
    totalAkhir+=r.ap;totalAwal+=r.aw;totalTambah+=r.t;totalKurang+=r.k;
    if(nilaiSimda!==null){totalSimda+=Number(nilaiSimda)||0;simdaTersedia++;}
  });
  var simdaLengkap=simdaTersedia===kategori.keys.length;
  var totalSel=simdaLengkap?Math.abs(totalAkhir-totalSimda):null;
  var pembandingNote=simdaLengkap?'Selisih dihitung dari total Saldo Akhir Rekon dikurangi total Saldo Akhir SIMDA.':('Saldo Akhir SIMDA belum tersedia lengkap ('+simdaTersedia+' dari '+kategori.keys.length+' kelompok).');
  var opts=db.skpd.map(function(x){return '<option value="'+escapeHtmlApp(x.id)+'" '+(x.id===s.id?'selected':'')+'>'+escapeHtmlApp(x.nama)+'</option>';}).join('');
  var komposisiAset=[
    {k:'persediaan',nm:'Persediaan'},
    {k:'kib_a',nm:'Tanah'},{k:'kib_b',nm:'Peralatan dan Mesin'},
    {k:'kib_c',nm:'Gedung dan Bangunan'},{k:'kib_d',nm:'Jalan, Irigasi dan Jaringan'},
    {k:'kib_e',nm:'Aset Tetap Lainnya'},{k:'kib_f',nm:'Konstruksi Dalam Pengerjaan'},
    {k:'aset_rb',nm:'Aset Rusak Berat'},{k:'aset_tb',nm:'Aset Tidak Berwujud'},
    {k:'aset_mp',nm:'Aset Dimanfaatkan Pihak Lain'}
  ].filter(function(a){return dashboardAssetMode==='persediaan'?a.k==='persediaan':a.k!=='persediaan';});
  var colors=['#2676c9','#19a8a0','#f1a72b','#7c67ce','#28a879','#e16b7b','#d97706','#64748b','#0d9488','#0f766e'];
  var kibHtml=komposisiAset.map(function(a){var r=rekaps[a.k],i=AKUN.findIndex(function(x){return x.k===a.k;});return '<div class="kib-item"><span class="kib-name"><i class="dot" style="background:'+colors[i]+'"></i>'+escapeHtmlApp(a.nm)+'</span><b>Rp '+rpMutasi(r.ap,2)+'</b></div>';}).join('');
  var activity=[];kategori.keys.forEach(function(k){var a=AKUN.find(function(x){return x.k===k;});(db.mut[k]||[]).forEach(function(x){activity.push({a:a.nm,x:x});});});activity.sort(function(a,b){return (b.x.tgl||'').localeCompare(a.x.tgl||'');});
  var act=activity.slice(0,4).map(function(z){return '<div class="activity"><div class="activity-icon">↗</div><div><b>'+escapeHtmlApp(z.a)+'</b><div>'+escapeHtmlApp(z.x.ur)+'</div><small style="color:#8393a8">'+escapeHtmlApp(z.x.tgl||'-')+' · Rp '+rpMutasi(Number(z.x.t||0)+Number(z.x.k||0),2)+'</small></div></div>';}).join('')||'<div class="activity"><div class="activity-icon">✓</div><div>Belum ada aktivitas mutasi pada kategori '+escapeHtmlApp(kategori.nama.toLowerCase())+'.</div></div>';
  var balance=simdaLengkap&&totalSel===0;
  var dasarKesesuaian=Math.max(Math.abs(totalAkhir),Math.abs(totalSimda));
  var kesesuaianPersen=simdaLengkap?(dasarKesesuaian===0?100:Math.max(0,Math.min(100,100-(totalSel/dasarKesesuaian*100)))):null;
  var arcRadius=82, arcCircumference=2*Math.PI*arcRadius, arcLength=arcCircumference*0.75;
  var arcOffset=simdaLengkap?arcLength-(kesesuaianPersen/100)*arcLength:arcLength;
  var arcAngle=(135+(simdaLengkap?kesesuaianPersen:0)*2.7)*Math.PI/180;
  var arcKnobX=110+arcRadius*Math.cos(arcAngle), arcKnobY=110+arcRadius*Math.sin(arcAngle);
  var klikKategori=' role="button" tabindex="0" onclick="gantiKategoriDashboard()" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();gantiKategoriDashboard();}" title="Klik untuk mengganti kategori aset"';
  return '<div id="operatorReconNotice" style="display:none;margin-bottom:14px"></div><section class="hero"><h2>Selamat Datang di Sikayangan V.1</h2><span class="hero-tag">✦ Satu data · Rekonsiliasi · Akuntabilitas</span></section>'+
  '<div class="kpi-grid"><div class="kpi blue dashboard-category-card"'+klikKategori+'><div class="k-label">TOTAL NILAI '+kategori.nama+'</div><div class="k-value">Rp '+rpMutasi(totalAkhir,2)+'</div><div class="k-note">'+escapeHtmlApp(kategori.catatan)+' · Klik untuk ganti kategori</div></div><div class="kpi green dashboard-category-card"'+klikKategori+'><div class="k-label">MUTASI TAMBAH · '+kategori.nama+'</div><div class="k-value">Rp '+rpMutasi(totalTambah,2)+'</div><div class="k-note">Total penambahan pada kategori ini</div></div><div class="kpi amber dashboard-category-card"'+klikKategori+'><div class="k-label">MUTASI KURANG · '+kategori.nama+'</div><div class="k-value">Rp '+rpMutasi(totalKurang,2)+'</div><div class="k-note">Total pengurangan pada kategori ini</div></div><div class="kpi '+(simdaLengkap?(balance?'green':'red'):'amber')+' dashboard-category-card"'+klikKategori+'><div class="k-label">STATUS REKONSILIASI · '+kategori.nama+'</div><div class="k-value">'+(simdaLengkap?(balance?'BALANCE':'SELISIH'):'DATA SIMDA')+'</div><div class="k-note">'+(simdaLengkap?(balance?'Tidak terdapat selisih':'Total selisih Rp '+rpMutasi(totalSel,2)):'Data pembanding belum lengkap')+' · Klik untuk ganti kategori</div></div></div>'+
  '<div class="dash-grid"><div class="card"><div class="ch"><h2>Komposisi '+(kategori.id==='persediaan'?'Persediaan':'Aset Tetap dan Aset Lainnya')+'</h2><span class="bdg">'+komposisiAset.length+' '+(komposisiAset.length===1?'Kelompok':'Kelompok')+'</span></div><div class="kib-list">'+kibHtml+'</div><p style="font-size:10px;color:#8393a8;margin:12px 0 0">Rincian saldo akhir mengikuti kategori yang dipilih pada kartu Dashboard.</p></div>'+
  '<div class="card admin-monitoring-card"><div id="monitoringSummary" class="kpi-grid dashboard-monitoring-summary">Memuat data monitoring...</div><div id="monitoringTable" class="table-wrap admin-monitoring-table" style="display:none"></div></div></div>'+
  '<div class="dash-lower"><div class="card"><div class="ch"><h2>Aktivitas Mutasi Terakhir · '+kategori.nama+'</h2></div>'+act+'</div>'+
  '<div class="card"><div class="ch"><h2>Identitas BAR</h2></div><p style="font-size:12px;color:#64748b">Periksa nomor, tanggal, periode, dan para pihak sebelum mencetak atau mengajukan verifikasi.</p><button class="btn btn-p" onclick="go(\'identitas\')">Buka Identitas BAR</button><button class="btn" style="margin-left:6px" onclick="go(\'cetak\')">Cetak Paket BAR</button></div>'+
  '<div class="card status-card"><div class="ch"><h2>Rekonsiliasi · '+kategori.nama+'</h2></div><div class="arc-gauge-card"><svg class="arc-svg" viewBox="0 0 220 200" role="img" aria-label="Tingkat kesesuaian rekonsiliasi"><defs><linearGradient id="gradRekonDashboard" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stop-color="#0284c7"/><stop offset="50%" stop-color="#10b981"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs><circle cx="110" cy="110" r="56" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="5"/><circle cx="110" cy="110" r="82" fill="none" stroke="#e5e7eb" stroke-width="20" stroke-linecap="round" stroke-dasharray="'+arcLength.toFixed(3)+' '+arcCircumference.toFixed(3)+'" transform="rotate(135 110 110)"/><circle class="arc-fill" cx="110" cy="110" r="82" fill="none" stroke="url(#gradRekonDashboard)" stroke-width="20" stroke-linecap="round" stroke-dasharray="'+arcLength.toFixed(3)+' '+arcCircumference.toFixed(3)+'" stroke-dashoffset="'+arcOffset.toFixed(3)+'" transform="rotate(135 110 110)"/><circle cx="'+arcKnobX.toFixed(2)+'" cy="'+arcKnobY.toFixed(2)+'" r="6" fill="#fff" stroke="#10b981" stroke-width="2"/></svg><div class="arc-center-text"><span>'+(simdaLengkap?Math.round(kesesuaianPersen)+'%':'—')+'</span><small>'+(simdaLengkap?(balance?'Sesuai':'Kesesuaian'):'Data SIMDA')+'</small></div></div><div style="font-size:10px;color:#64748b;margin:0 0 8px">Perbandingan nilai akhir untuk SKPD aktif</div><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;font-size:11px;padding:8px 0;border-top:1px solid #e8edf3"><span>Saldo Akhir Rekon</span><b style="text-align:right">Rp '+rpMutasi(totalAkhir,2)+'</b></div><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;font-size:11px;padding:8px 0;border-top:1px solid #e8edf3"><span>Saldo Akhir SIMDA</span><b style="text-align:right">'+(simdaLengkap?'Rp '+rpMutasi(totalSimda,2):'Belum tersedia lengkap')+'</b></div><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;font-size:11px;padding:8px 0;border-top:1px solid #e8edf3"><strong>Total Selisih</strong><b style="text-align:right;color:'+(simdaLengkap?(balance?'var(--ok)':'var(--er)'):'var(--muted)')+'">'+(simdaLengkap?'Rp '+rpMutasi(totalSel,2):'—')+'</b></div><div style="font-size:10px;color:#64748b;line-height:1.5;margin:2px 0 8px">'+pembandingNote+'</div><button class="btn btn-p" style="width:100%;margin-top:5px" onclick="go(\'saldo_akhir\')">Buka Rincian Rekonsiliasi</button></div></div>';
}
function perbaruiRingkasanDashboardAktif() {
  if (view !== 'dashboard') return false;
  var app = document.getElementById('app');
  if (!app) return false;
  var fresh = document.createElement('div');
  fresh.innerHTML = vDash();

  [
    '.kpi-grid',
    '.dash-grid > .card:first-child',
    '.dash-lower > .card:first-child',
    '.dash-lower .status-card'
  ].forEach(function(selector) {
    var current = app.querySelector(selector);
    var updated = fresh.querySelector(selector);
    if (current && updated) current.replaceWith(updated);
  });
  return true;
}

window.gantiKategoriDashboard=function(){
  var urutan=['tetap','lainnya','persediaan'];
  var i=urutan.indexOf(dashboardAssetMode);
  dashboardAssetMode=urutan[(i+1)%urutan.length];
  perbaruiRingkasanDashboardAktif();
};
var editIdx = null;
function isTransferOut(k, jns) { return ['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f','aset_tb'].indexOf(k)>=0 && jns==='Transfer Keluar (Mutasi Antar-SKPD)'; }
function jenisDokumenBuktiPenghapusan(alasan) {
  var peta = {
    'Hibah':'NPHD',
    'Lelang':'Risalah Lelang',
    'Rusak Berat':'Berita Acara Ubah Kondisi',
    'Penyertaan Modal':'Perda Penyertaan Modal',
    'Pemusnahan':'Berita Acara Pemusnahan',
    'Hilang karena pencurian':'Surat Keterangan Kehilangan Kepolisian'
  };
  return peta[String(alasan || '').trim()] || '';
}

function masterKibPenghapusanAktif(){if(view.indexOf('kib_')===0)return view;if(view==='aset_tb')return 'aset_tb';if(view==='aset_rb'){var pilih=document.getElementById('mpenghapusan-kib');return pilih?pilih.value:'';}return '';}
window.tambahBarisAsetPenghapusan = function(nama, nilai, kodeBarang, masterKib) {
  var wrap=document.getElementById('daftar-aset-penghapusan');
  if(!wrap)return;
  var row=document.createElement('div');
  row.className='penghapusan-asset-row';
  row.style.cssText='display:grid;grid-template-columns:minmax(0,2fr) minmax(130px,1fr) auto;gap:8px;align-items:end;margin-top:8px;';
  row.innerHTML='<div class="fg"><label>Nama Aset / Uraian Barang</label><input class="penghapusan-aset-nama" placeholder="Nama aset" value="'+escapeHtmlApp(nama||'')+'"></div><div class="fg"><label>Nilai (Rp)</label><input class="penghapusan-aset-nilai" type="number" min="0" step="0.0001" placeholder="Nilai aset" value="'+escapeHtmlApp(nilai==null?'':nilai)+'"></div><button type="button" class="btn btn-er" style="height:38px;margin-bottom:0;" onclick="hapusBarisAsetPenghapusan(this)">Hapus</button>';
  wrap.appendChild(row);var namaInput=row.querySelector('.penghapusan-aset-nama'),key=masterKibPenghapusanAktif();if(key)aktifkanAutocompleteMasterBarang(namaInput,key);namaInput.dataset.kodeBarang=kodeBarang||'';if(masterKib)namaInput.dataset.masterKib=masterKib;
};
window.hapusBarisAsetPenghapusan = function(btn) {
  var wrap=document.getElementById('daftar-aset-penghapusan');
  var rows=wrap?wrap.querySelectorAll('.penghapusan-asset-row'):[];
  if(rows.length<=1)return alert('Minimal harus ada satu aset.');
  var row=btn&&btn.closest?btn.closest('.penghapusan-asset-row'):null;
  if(row)row.remove();
};

window.tambahBarisAsetMutasi = function(nama, nilai, namaTujuan, kodeBarang, masterKib, kodeBarangTujuan, masterKibTujuan) {
  var wrap=document.getElementById('daftar-aset-mutasi');if(!wrap)return;
  var row=document.createElement('div');row.className='mutasi-asset-row';
  row.style.cssText='display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1.5fr) minmax(125px,1fr) auto;gap:8px;align-items:end;margin-top:8px;';
  row.innerHTML='<div class="fg"><label>Nama Aset Asal / Uraian Barang</label><input class="mutasi-aset-nama" placeholder="Nama aset" value="'+escapeHtmlApp(nama||'')+'"></div><div class="fg mutasi-aset-tujuan-wrap"><label>Nama Aset Tujuan</label><input class="mutasi-aset-tujuan" placeholder="Nama setelah reklasifikasi" value="'+escapeHtmlApp(namaTujuan||'')+'"></div><div class="fg"><label>Nilai (Rp)</label><input class="mutasi-aset-nilai" type="number" min="0" step="0.0001" placeholder="Nilai aset" value="'+escapeHtmlApp(nilai==null?'':nilai)+'"></div><button type="button" class="btn btn-er" style="height:38px;margin-bottom:0;" onclick="hapusBarisAsetMutasi(this)">Hapus</button>';
  var tw=row.querySelector('.mutasi-aset-tujuan-wrap'),sel=document.getElementById('mjns'),j=sel?getJnsList(view)[Number(sel.value)]:null;if(tw)tw.style.display=j&&j.internalReclass?'':'none';wrap.appendChild(row);if(j&&j.internalReclass){var tujuanInput=row.querySelector('.mutasi-aset-tujuan'),targetKib=j.dynamicTarget?(document.getElementById('mtarget')?document.getElementById('mtarget').value:''):j.to;if(tujuanInput&&isMasterBarangKey(targetKib)){aktifkanAutocompleteMasterBarang(tujuanInput,targetKib);tujuanInput.dataset.kodeBarang=kodeBarangTujuan||'';if(masterKibTujuan)tujuanInput.dataset.masterKib=masterKibTujuan;}}if(view==='aset_rb'||view==='aset_tb'||view==='aset_mp'||view.indexOf('kib_')===0){var namaInput=row.querySelector('.mutasi-aset-nama'),kibMaster=view==='aset_tb'?'aset_tb':(view.indexOf('kib_')===0?view:(view==='aset_mp'&&j&&j.to&&j.to.indexOf('kib_')===0?j.to:(j&&j.asal==='rusak'?j.to:'')));if(kibMaster)aktifkanAutocompleteMasterBarang(namaInput,kibMaster);namaInput.dataset.kodeBarang=kodeBarang||'';if(masterKib)namaInput.dataset.masterKib=masterKib;}
};
window.hapusBarisAsetMutasi=function(btn){var wrap=document.getElementById('daftar-aset-mutasi'),rows=wrap?wrap.querySelectorAll('.mutasi-asset-row'):[];if(rows.length<=1)return alert('Minimal harus ada satu aset.');var row=btn&&btn.closest?btn.closest('.mutasi-asset-row'):null;if(row)row.remove();};
window.aktifkanBatchMutasi=function(){var single=document.getElementById('mutasi-single-asset-fields'),batch=document.getElementById('mutasi-batch-mutasi'),list=document.getElementById('daftar-aset-mutasi');if(!single||!batch||!list)return;var namaInput=document.getElementById('mur'),nama=namaInput.value,nilai=document.getElementById('mnil').value,tujuanInput=document.getElementById('mnamatujuan'),tujuan=tujuanInput?tujuanInput.value:'',kode=namaInput.dataset.kodeBarang||'',kodeTujuan=tujuanInput?tujuanInput.dataset.kodeBarang||'':'',masterTujuan=tujuanInput?tujuanInput.dataset.masterKib||'':'';list.innerHTML='';window.tambahBarisAsetMutasi(nama,nilai,tujuan,kode,namaInput.dataset.masterKib||'',kodeTujuan,masterTujuan);batch.setAttribute('data-active','1');batch.style.display='block';single.style.display='none';var btn=document.getElementById('mutasi-add-asset-button');if(btn)btn.style.display='none';var target=document.getElementById('reclass-name-wrap');if(target)target.style.display='none';};

window.toggleTransferField = function(targetChanged) {
  var k=view, sel=document.getElementById('mjns'), wrap=document.getElementById('transfer-destination-wrap');
  if(!sel)return;
  var j=getJnsList(k)[Number(sel.value)];
  if(k==='aset_mp'){var namaKembali=document.getElementById('mur'),masterKembali=j&&j.to&&j.to.indexOf('kib_')===0?j.to:'';if(namaKembali){var masterLama=namaKembali.dataset.masterKib||'';if(masterLama!==masterKembali){namaKembali.value='';namaKembali.dataset.kodeBarang='';}if(masterKembali)aktifkanAutocompleteMasterBarang(namaKembali,masterKembali);else{namaKembali.dataset.masterKib='';namaKembali.dataset.kodeBarang='';}}}
  if(wrap)wrap.style.display=j&&isTransferOut(k,j.l)?'block':'none';
  var tw=document.getElementById('reclass-target-wrap'), nw=document.getElementById('reclass-name-wrap');
  if(tw)tw.style.display=j&&j.dynamicTarget?'block':'none';
  if(nw)nw.style.display=j&&j.internalReclass?'block':'none';
  var targetKey=j&&j.internalReclass?(j.dynamicTarget?(document.getElementById('mtarget')?document.getElementById('mtarget').value:''):j.to):'';
  var targetName=document.getElementById('mnamatujuan');
  if(targetName&&j&&j.internalReclass){var oldTargetKib=targetName.dataset.masterKib||'';if(targetChanged&&oldTargetKib!==targetKey){targetName.value='';targetName.dataset.kodeBarang='';}if(isMasterBarangKey(targetKey)){aktifkanAutocompleteMasterBarang(targetName,targetKey);}else{targetName.dataset.masterKib='';targetName.dataset.kodeBarang='';}}
  var pw=document.getElementById('pemanfaatan-party-wrap'), kibKeys=['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f','aset_tb'];
  var perluPihak=j&&((kibKeys.indexOf(k)>=0&&j.to==='aset_mp')||(k==='aset_mp'&&kibKeys.indexOf(j.to)>=0&&(j.asal==='sewa'||j.asal==='pinjam')));
  if(pw)pw.style.display=perluPihak?'block':'none';
  var hw=document.getElementById('hibah-party-wrap');
  if(hw)hw.style.display=j&&/hibah/i.test(j.l)?'block':'none';
  var pwg=document.getElementById('penghapusan-fields');
  var isPenghapusan=!!(j && j.l==='Penghapusan / Pemindahtanganan');
  var hapusKibWrap=document.getElementById('penghapusan-kib-wrap');if(hapusKibWrap)hapusKibWrap.style.display=isPenghapusan&&k==='aset_rb'?'block':'none';
  if(pwg)pwg.style.display=isPenghapusan?'grid':'none';
  var singleAsset=document.getElementById('mutasi-single-asset-fields'),batchAsset=document.getElementById('mutasi-batch-penghapusan'),batchMutasi=document.getElementById('mutasi-batch-mutasi');
  var batchActive=!!(batchMutasi&&batchMutasi.getAttribute('data-active')==='1'),addAssetButton=document.getElementById('mutasi-add-asset-button');
  if(k==='aset_mp'&&batchMutasi){var masterBatchMP=j&&j.to&&j.to.indexOf('kib_')===0?j.to:'';Array.prototype.forEach.call(batchMutasi.querySelectorAll('.mutasi-aset-nama'),function(input){var masterSebelum=input.dataset.masterKib||'';if(masterSebelum!==masterBatchMP){input.value='';input.dataset.kodeBarang='';}if(masterBatchMP)aktifkanAutocompleteMasterBarang(input,masterBatchMP);else{input.dataset.masterKib='';input.dataset.kodeBarang='';}});}
  if(batchMutasi)Array.prototype.forEach.call(batchMutasi.querySelectorAll('.mutasi-aset-tujuan'),function(input){var oldTargetKib=input.dataset.masterKib||'';if(targetChanged&&oldTargetKib!==targetKey){input.value='';input.dataset.kodeBarang='';}if(isMasterBarangKey(targetKey)){aktifkanAutocompleteMasterBarang(input,targetKey);}else{input.dataset.masterKib='';input.dataset.kodeBarang='';}});
  if(singleAsset)singleAsset.style.display=(isPenghapusan||batchActive)?'none':'grid';
  if(batchAsset)batchAsset.style.display=isPenghapusan?'block':'none';
  if(batchMutasi)batchMutasi.style.display=(!isPenghapusan&&batchActive)?'block':'none';
  if(addAssetButton)addAssetButton.style.display=(!isPenghapusan&&!batchActive&&editIdx===null)?'inline-flex':'none';
  if(nw&&j&&j.internalReclass&&batchActive)nw.style.display='none';
  if(batchMutasi)Array.prototype.forEach.call(batchMutasi.querySelectorAll('.mutasi-aset-tujuan-wrap'),function(el){el.style.display=j&&j.internalReclass?'':'none';});
  if(isPenghapusan){var masterHapus=masterKibPenghapusanAktif(),daftarHapus=document.getElementById('daftar-aset-penghapusan');if(daftarHapus)Array.prototype.forEach.call(daftarHapus.querySelectorAll('.penghapusan-aset-nama'),function(input){var lama=input.dataset.masterKib||'';if(lama!==masterHapus){input.value='';input.dataset.kodeBarang='';}if(masterHapus)aktifkanAutocompleteMasterBarang(input,masterHapus);else{input.dataset.masterKib='';input.dataset.kodeBarang='';}});}
  var jw=document.getElementById('jenis-dokumen-lain-wrap');
  var jd=document.getElementById('mjenisDokPenghapusan');
  if(jw)jw.style.display=isPenghapusan&&jd&&jd.value==='lainnya'?'block':'none';
  aturMasterBarangRusakBerat();
  var tglWrap=document.getElementById('mutasi-tanggal-wrap');
  var dokWrap=document.getElementById('mutasi-nomor-wrap');
  if(tglWrap)tglWrap.style.display=isPenghapusan?'none':'';
  if(dokWrap)dokWrap.style.display=isPenghapusan?'none':'';
  var headerFields=document.getElementById('mutasi-header-fields');
  if(headerFields)headerFields.style.gridTemplateColumns=isPenghapusan?'minmax(0,1fr)':'';

  var jenisBukti=document.getElementById('mjenisDokPenghapusan');
  var alasanBukti=document.getElementById('malasanPenghapusan');
  var labelBukti=document.getElementById('label-nomor-dokumen-bukti');
  var jenisOtomatis=jenisDokumenBuktiPenghapusan(alasanBukti&&alasanBukti.value);
  if(jenisBukti)jenisBukti.value=jenisOtomatis;
  if(labelBukti)labelBukti.textContent=jenisOtomatis==='Risalah Lelang'?'Nomor Risalah Lelang':'Nomor '+(jenisOtomatis||'Dokumen Bukti');
};

function vMutasi(m) {
  var r = rekap(m.k);
  var jList = getJnsList(m.k);
  var jOpts = jList.map(function(j,i){ return '<option value="'+i+'">'+escapeHtmlApp(j.l)+' ('+(j.a==='t'?'TAMBAH':'KURANG')+')</option>'; }).join('');
  var trs = r.rows.length===0 ? '<tr><td colspan="8" class="ctr">Belum ada mutasi</td></tr>' : r.rows.map(function(x,i){
    var btn = x.auto
      ? '<span class="bdg" style="color:#fff;">Auto</span>'
      : '<div style="display:flex;gap:4px;justify-content:center;">' +
          '<button class="btn btn-p" style="padding:3px 7px;font-size:11px;" onclick="editMut(\''+m.k+'\','+x.idx+')">Edit</button>' +
          '<button class="btn btn-er" onclick="delMut(\''+m.k+'\','+x.idx+')">Hapus</button>' +
        '</div>';
    var uraianTabel=x.internalReclass?(x.sourceKey?(x.namaTujuan+' ← '+x.namaAsal):(x.ur+' → '+x.namaTujuan)):x.ur;
    return '<tr class="'+(x.auto?'auto':'')+'"><td class="ctr">'+(i+1)+'</td><td class="ctr">'+escapeHtmlApp(x.tgl)+'</td><td>'+escapeHtmlApp(x.dok||'-')+'</td><td>'+escapeHtmlApp(uraianTabel)+'</td><td>'+escapeHtmlApp(x.jns)+'</td><td class="num">'+(x.t>0?rpMutasi(x.t,x.desimal):'-')+'</td><td class="num">'+(x.k>0?rpMutasi(x.k,x.desimal):'-')+'</td><td class="ctr">'+btn+'</td></tr>';
  }).join('');

  var btnForm = editIdx !== null
    ? '<button class="btn btn-ok" onclick="addMut(\''+m.k+'\')">Simpan Perubahan</button> <button class="btn" onclick="batalEdit()">Batal</button>'
    : '<button class="btn btn-p" onclick="addMut(\''+m.k+'\')">+ Tambahkan Mutasi</button>';

  var formHtml = '<div class="card"><div class="ch"><h2>'+(editIdx!==null?'Edit Mutasi - ':'Input Mutasi - ')+m.nm+'</h2></div><div class="g3" id="mutasi-header-fields">' +
    '<div class="fg" id="mutasi-tanggal-wrap"><label for="mtgl">Tanggal</label><input type="date" id="mtgl" value="'+escapeHtmlApp(db.id.tgl)+'"></div>' +
    '<div class="fg" id="mutasi-nomor-wrap"><label for="mdok">No. BAST/SP2D</label><input id="mdok" placeholder="No. Dokumen"></div>' +
    '<div class="fg"><label>Jenis Mutasi</label><select id="mjns" onchange="toggleTransferField()">'+jOpts+'</select></div></div>' +
    '<div class="g2" id="penghapusan-fields" style="display:none;">' +
    '<div class="fg"><label for="mnomorSKPenghapusan">Nomor SK Penghapusan</label><input id="mnomorSKPenghapusan" placeholder="Nomor Keputusan Wali Kota"></div>' +
    '<div class="fg"><label for="mtanggalSKPenghapusan">Tanggal SK Penghapusan</label><input type="date" id="mtanggalSKPenghapusan"></div>' +
    '<div class="fg"><label for="malasanPenghapusan">Alasan Penghapusan</label><select id="malasanPenghapusan" onchange="toggleTransferField()"><option value="">Pilih alasan</option><option value="Hibah">Hibah</option><option value="Lelang">Lelang</option><option value="Rusak Berat">Rusak Berat</option><option value="Pemusnahan">Pemusnahan</option><option value="Penyertaan Modal">Penyertaan Modal</option><option value="Hilang karena pencurian">Hilang karena pencurian</option></select></div>' +
    '<div class="fg"><label for="mjenisDokPenghapusan">Jenis Dokumen Bukti (Otomatis)</label><input id="mjenisDokPenghapusan" readonly placeholder="Ditentukan berdasarkan alasan penghapusan"></div>' +
    '<div class="fg"><label id="label-nomor-dokumen-bukti" for="mnomorDokumenBukti">Nomor Dokumen Bukti</label><input id="mnomorDokumenBukti" placeholder="Nomor Risalah Lelang / dokumen bukti"></div>' +
    '<div class="fg"><label for="mtanggalDokumenBukti">Tanggal Dokumen Bukti</label><input type="date" id="mtanggalDokumenBukti"></div>' +
    '</div>' +
    '<div class="fg" id="transfer-destination-wrap" style="display:none;"><label>SKPD Tujuan Mutasi</label><select id="mto">'+db.skpd.filter(function(s){return String(s.id)!==String(db.id.skpd);}).map(function(s){return '<option value="'+escapeHtmlApp(s.id)+'">'+escapeHtmlApp(s.nama)+'</option>';}).join('')+'</select></div>' +
    '<div class="fg" id="reclass-target-wrap" style="display:none;"><label>Kelompok Aset Tujuan</label><select id="mtarget" onchange="toggleTransferField(true)">'+KIB_TARGETS.map(function(t){return '<option value="'+escapeHtmlApp(t.k)+'">'+escapeHtmlApp(assetLabel(t.k))+'</option>';}).join('')+'</select></div>' +
    '<div class="g2" id="mutasi-single-asset-fields">' +
    '<div class="fg"><label>Nama Aset Asal / Uraian Barang</label><input id="mur" placeholder="Nama aset sebelum reklasifikasi"></div>' +
    '<div class="fg"><label>Nilai (Rp)</label><input type="number" id="mnil" step="0.0001" min="0" placeholder="Contoh: 1250000.1234"></div></div>' +
    '<button type="button" class="btn" id="mutasi-add-asset-button" onclick="aktifkanBatchMutasi()" style="margin-top:8px;">+ Tambah Aset Lain</button>' +
    '<div class="card" id="mutasi-batch-mutasi" data-active="0" style="display:none;padding:14px;margin:12px 0;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><b>Daftar Aset Mutasi</b><button type="button" class="btn btn-p" onclick="tambahBarisAsetMutasi()">+ Tambah Aset</button></div>' +
    '<div id="daftar-aset-mutasi"></div>' +
    '<p style="font-size:12px;color:#64748b;margin:10px 0 0;">Tanggal, nomor dokumen, jenis mutasi, dan keterangan pendukung di atas digunakan bersama untuk seluruh aset dalam daftar ini.</p></div>' +
    '<div class="fg" id="penghapusan-kib-wrap" style="display:none;"><label for="mpenghapusan-kib">Kelompok KIB Asal Aset</label><select id="mpenghapusan-kib" onchange="toggleTransferField()"><option value="">Pilih KIB asal</option>'+KIB_TARGETS.map(function(t){return '<option value="'+escapeHtmlApp(t.k)+'">'+escapeHtmlApp(t.n)+'</option>';}).join('')+'</select><small style="color:#64748b;">Pilih KIB asal agar nama aset dicocokkan dengan master yang benar.</small></div>' +
    '<div class="card" id="mutasi-batch-penghapusan" style="display:none;padding:14px;margin:12px 0;">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><b>Daftar Aset yang Dihapus</b><button type="button" class="btn btn-p" onclick="tambahBarisAsetPenghapusan()">+ Tambah Aset</button></div>' +
    '<div id="daftar-aset-penghapusan"></div>' +
    '<p style="font-size:12px;color:#64748b;margin:10px 0 0;">Dokumen penghapusan di atas digunakan bersama untuk seluruh aset dalam daftar ini. Setiap aset tetap dicatat sebagai transaksi tersendiri.</p></div>' +
    '<div class="fg" id="reclass-name-wrap" style="display:none;"><label>Nama Aset Setelah Reklasifikasi (diisi tersendiri)</label><input id="mnamatujuan" placeholder="Nama aset pada kelompok tujuan"></div>' +
    '<div class="fg" id="pemanfaatan-party-wrap" style="display:none;"><label>Pihak yang Memanfaatkan</label><input id="mpihak" placeholder="Nama instansi / penyewa / pihak pemanfaat"></div>' +
    '<div class="fg" id="hibah-party-wrap" style="display:none;"><label>Pihak Pemberi Hibah</label><input id="mpemberi" placeholder="Nama instansi / pihak pemberi hibah"></div>' +
    btnForm + '</div>';
  setTimeout(function(){
    window.toggleTransferField();
    if(m.k.indexOf('kib_')===0)aktifkanAutocompleteMasterBarang(document.getElementById('mur'),m.k);else if(m.k==='aset_tb')aktifkanAutocompleteMasterBarang(document.getElementById('mur'),'aset_tb');else if(m.k==='aset_mp'){var jKembali=getJnsList(m.k)[Number(document.getElementById('mjns').value)],kibAsal=jKembali&&jKembali.to&&jKembali.to.indexOf('kib_')===0?jKembali.to:'';if(kibAsal)aktifkanAutocompleteMasterBarang(document.getElementById('mur'),kibAsal);}
    var daftar=document.getElementById('daftar-aset-penghapusan');
    if(daftar&&!daftar.children.length)window.tambahBarisAsetPenghapusan();
  },0);
  var operatorTabs = '';
  var currentRole = window.EREKON_CURRENT_USER && window.EREKON_CURRENT_USER.role;
  if (currentRole === 'operator' || currentRole === 'admin') {
    var kibTabs = [
      {k:'kib_a',label:'KIB A · Tanah'},{k:'kib_b',label:'KIB B · Peralatan dan Mesin'},
      {k:'kib_c',label:'KIB C · Gedung dan Bangunan'},{k:'kib_d',label:'KIB D · Jalan, Irigasi dan Jaringan'},
      {k:'kib_e',label:'KIB E · Aset Tetap Lainnya'},{k:'kib_f',label:'KIB F · Konstruksi Dalam Pengerjaan'}
    ];
    var asetTabs = [
      {k:'aset_rb',label:'Rusak Berat'},{k:'aset_tb',label:'ATB'},{k:'aset_mp',label:'Dimanfaatkan Pihak Lain'}
    ];
    if (m.k.indexOf('kib_') === 0) operatorTabs = vOperatorTabNav(kibTabs, m.k, 'Aset Tetap', 'Kelompok KIB');
    else if (['aset_rb','aset_tb','aset_mp'].indexOf(m.k) !== -1) operatorTabs = vOperatorTabNav(asetTabs, m.k, 'Aset Lainnya', 'Kelompok aset');
  }
  return operatorTabs + formHtml +
    '<div class="card"><div class="ch"><h2>Rincian '+m.nm+'</h2><span class="mutation-balance"><span>Awal: Rp '+rp(r.aw)+'</span><span>Akhir: Rp '+rp(r.ap)+'</span></span></div>' +
    '<div class="mutation-table-scroll"><table class="mutation-table"><thead><tr><th style="width:40px;">No</th><th style="width:95px;">Tgl</th><th style="width:120px;">Dokumen</th><th>Uraian</th><th style="width:180px;">Jenis</th><th style="width:165px;">Tambah</th><th style="width:165px;">Kurang</th><th style="width:110px;">Aksi</th></tr></thead><tbody>'+trs+'</tbody>' +

    '<tfoot><tr style="font-weight:bold;background:#f8fafc;"><td colspan="5" class="num">TOTAL</td><td class="num">Rp '+rpMutasi(r.t,digitMutasi(r.rows,'t'))+'</td><td class="num">Rp '+rpMutasi(r.k,digitMutasi(r.rows,'k'))+'</td><td></td></tr></tfoot></table></div>' +
    catBox(m, r) + '</div>';
}
window.editMut = function(k, i) {
  if (db.mut[k][i] && db.mut[k][i].paired) return alert('Mutasi masuk ini dibuat otomatis dari SKPD asal. Perubahan dilakukan pada transaksi SKPD asal.');
  editIdx = i;
  render();
  var item = db.mut[k][i];
  var jList = getJnsList(k);
  var idxJns = jList.findIndex(function(j){ return j.l === item.jns; });
  document.getElementById('mtgl').value = item.tgl || db.id.tgl;
  document.getElementById('mdok').value = item.dok || '';
  if (idxJns >= 0) document.getElementById('mjns').value = idxJns;
  document.getElementById('mur').value = item.ur || '';document.getElementById('mur').dataset.kodeBarang=item.kodeBarang||'';document.getElementById('mur').dataset.masterKib=item.masterKib||'';
  if (document.getElementById('mnamatujuan')) {var targetEdit=document.getElementById('mnamatujuan');targetEdit.value=item.namaTujuan||'';targetEdit.dataset.kodeBarang=item.kodeBarangTujuan||'';targetEdit.dataset.masterKib=item.masterKibTujuan||'';}
  if (document.getElementById('mtarget') && item.to) document.getElementById('mtarget').value = item.to;
  if (document.getElementById('mpihak')) document.getElementById('mpihak').value = item.pihakPemanfaat || '';
  if (document.getElementById('mpemberi')) document.getElementById('mpemberi').value = item.pihakPemberi || '';
  if (document.getElementById('mnomorSKPenghapusan')) document.getElementById('mnomorSKPenghapusan').value = item.nomorSKPenghapusan || '';
  if (document.getElementById('mtanggalSKPenghapusan')) document.getElementById('mtanggalSKPenghapusan').value = item.tanggalSKPenghapusan || '';
  if (document.getElementById('malasanPenghapusan')) document.getElementById('malasanPenghapusan').value = item.alasanPenghapusan || '';
  if (document.getElementById('mjenisDokPenghapusan')) document.getElementById('mjenisDokPenghapusan').value = jenisDokumenBuktiPenghapusan(item.alasanPenghapusan);
  if (document.getElementById('mnomorDokumenBukti')) document.getElementById('mnomorDokumenBukti').value = item.nomorDokumenBukti || item.dok || '';
  if (document.getElementById('mtanggalDokumenBukti')) document.getElementById('mtanggalDokumenBukti').value = item.tanggalDokumenBukti || item.tgl || '';
  document.getElementById('mnil').value = item.nilRaw || (item.t > 0 ? item.t : item.k);
  if(item.jns==='Penghapusan / Pemindahtanganan'){
    var daftarEdit=document.getElementById('daftar-aset-penghapusan');
    if(daftarEdit){daftarEdit.innerHTML='';var pilihKib=document.getElementById('mpenghapusan-kib');if(pilihKib&&item.masterKib)pilihKib.value=item.masterKib;window.tambahBarisAsetPenghapusan(item.ur,item.nilRaw||(item.t>0?item.t:item.k),item.kodeBarang,item.masterKib);}
  }
  if (document.getElementById('mto') && item.toSkpdId) document.getElementById('mto').value = item.toSkpdId;
  window.toggleTransferField();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.batalEdit = function() {
  editIdx = null;
  render();
};

window.addMut = function(k, batchItem) {
  var jList=getJnsList(k), j=jList[document.getElementById('mjns').value];
  if(!j)return alert('Pilih jenis mutasi yang valid.');
  var isPenghapusan=j.l==='Penghapusan / Pemindahtanganan';
  if(!isPenghapusan&&!batchItem){
    var batchWrap=document.getElementById('mutasi-batch-mutasi');
    if(batchWrap&&batchWrap.getAttribute('data-active')==='1'){
      var batchRows=Array.prototype.slice.call(document.querySelectorAll('#daftar-aset-mutasi .mutasi-asset-row')),daftarBatch=[];
      for(var bi=0;bi<batchRows.length;bi++){
        var namaBatch=(batchRows[bi].querySelector('.mutasi-aset-nama').value||'').trim(),nilaiBatchRaw=(batchRows[bi].querySelector('.mutasi-aset-nilai').value||'').trim(),nilaiBatch=Number(nilaiBatchRaw),digitBatch=(nilaiBatchRaw.split('.')[1]||'').length,tujuanBatch=(batchRows[bi].querySelector('.mutasi-aset-tujuan').value||'').trim();
        if(!namaBatch||!nilaiBatchRaw||!isFinite(nilaiBatch)||nilaiBatch<=0)return alert('Lengkapi nama dan nilai pada setiap baris aset. Nilai harus lebih dari nol.');
        var namaBatchInput=batchRows[bi].querySelector('.mutasi-aset-nama'),masterAsalWajib=masterKibAsalMutasi(k,j);if(masterAsalWajib&&(!namaBatchInput.dataset.kodeBarang||namaBatchInput.dataset.masterKib!==masterAsalWajib))return alert('Pilih nama aset dari master '+assetLabel(masterAsalWajib)+' pada setiap baris.');var namaTujuanInput=batchRows[bi].querySelector('.mutasi-aset-tujuan'),masterTujuanWajib=j.internalReclass?(j.dynamicTarget?(document.getElementById('mtarget')?document.getElementById('mtarget').value:''):j.to):'',kodeTujuanBatch=namaTujuanInput?namaTujuanInput.dataset.kodeBarang||'':'',masterTujuanBatch=namaTujuanInput?namaTujuanInput.dataset.masterKib||'':'';if(masterTujuanWajib&&(!kodeTujuanBatch||masterTujuanBatch!==masterTujuanWajib))return alert('Pilih nama aset tujuan dari master '+assetLabel(masterTujuanWajib)+' pada setiap baris reklasifikasi.');
        if(digitBatch>4)return alert('Nilai setiap aset maksimal 4 angka di belakang koma.');
        if(j.internalReclass&&!tujuanBatch)return alert('Nama aset tujuan wajib diisi pada setiap baris reklasifikasi.');
        daftarBatch.push({nama:namaBatch,nilRaw:nilaiBatchRaw,namaTujuan:tujuanBatch,kodeBarang:namaBatchInput.dataset.kodeBarang||'',masterKib:namaBatchInput.dataset.masterKib||'',kodeBarangTujuan:kodeTujuanBatch,masterKibTujuan:masterTujuanBatch});
      }
      if(!daftarBatch.length)return alert('Tambahkan minimal satu aset.');
      for(var bj=0;bj<daftarBatch.length;bj++)window.addMut(k,daftarBatch[bj]);
      editIdx=null;sv();render();return;
    }
  }
  if(isPenghapusan){
    var nomorSK=document.getElementById('mnomorSKPenghapusan').value.trim();
    var tanggalSK=document.getElementById('mtanggalSKPenghapusan').value;
    var alasan=document.getElementById('malasanPenghapusan').value;
    var jenisBukti=jenisDokumenBuktiPenghapusan(alasan);
    var nomorBukti=document.getElementById('mnomorDokumenBukti').value.trim();
    var tanggalBukti=document.getElementById('mtanggalDokumenBukti').value;
    if(!nomorSK)return alert('Nomor SK Penghapusan wajib diisi.');
    if(!tanggalSK)return alert('Tanggal SK Penghapusan wajib diisi.');
    if(!alasan)return alert('Pilih alasan penghapusan.');
    if(!jenisBukti)return alert('Jenis dokumen bukti tidak dapat ditentukan. Periksa alasan penghapusan.');
    if(!nomorBukti)return alert('Nomor dokumen bukti penghapusan wajib diisi.');
    if(!tanggalBukti)return alert('Tanggal dokumen bukti penghapusan wajib diisi.');
    var daftar=document.getElementById('daftar-aset-penghapusan');
    var baris=daftar?Array.prototype.slice.call(daftar.querySelectorAll('.penghapusan-asset-row')):[];
    var aset=[];
    for(var ai=0;ai<baris.length;ai++){
      var inputHapus=baris[ai].querySelector('.penghapusan-aset-nama'),nama=(inputHapus.value||'').trim(),kodeHapus=inputHapus.dataset.kodeBarang||'',masterHapus=inputHapus.dataset.masterKib||'';
      var nilaiRaw=(baris[ai].querySelector('.penghapusan-aset-nilai').value||'').trim();
      var nilai=Number(nilaiRaw), digit=(nilaiRaw.split('.')[1]||'').length;
      if(!nama||!nilaiRaw||!isFinite(nilai)||nilai<=0)return alert('Lengkapi nama dan nilai pada setiap baris aset. Nilai harus lebih dari nol.');
      var masterWajibHapus=k==='aset_rb'?masterKibPenghapusanAktif():(k.indexOf('kib_')===0||k==='aset_tb'?k:'');if((k==='aset_rb'||isMasterBarangKey(masterWajibHapus))&&(!masterWajibHapus||!kodeHapus||masterHapus!==masterWajibHapus))return alert('Pilih nama aset dari master kelompok asal yang benar pada setiap baris penghapusan.');
      if(digit>4)return alert('Nilai setiap aset maksimal 4 angka di belakang koma.');
      aset.push({nama:nama,nilai:nilai,nilRaw:nilaiRaw,desimal:digit>2?4:2,kodeBarang:kodeHapus,masterKib:masterHapus});
    }
    if(!aset.length)return alert('Tambahkan minimal satu aset.');
    if(editIdx!==null&&aset.length!==1)return alert('Saat mengedit transaksi, ubah satu aset saja. Untuk menambah aset lain, gunakan input mutasi baru.');
    aset.forEach(function(a){
      var existing=editIdx!==null?db.mut[k][editIdx]:null;
      var obj={id:existing&&existing.id?existing.id:'MUT-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),transferId:null,tgl:tanggalSK,dok:nomorSK,ur:a.nama,jns:j.l,asal:null,pihakPemanfaat:'',pihakPemberi:'',alasanPenghapusan:alasan,nomorSKPenghapusan:nomorSK,tanggalSKPenghapusan:tanggalSK,jenisDokumenPenghapusan:jenisBukti,jenisDokumenPenghapusanLainnya:'',nomorDokumenBukti:nomorBukti,tanggalDokumenBukti:tanggalBukti,kodeBarang:a.kodeBarang||null,masterKib:a.masterKib||null,t:j.a==='t'?a.nilai:0,k:j.a==='k'?a.nilai:0,desimal:a.desimal,nilRaw:a.nilRaw,to:null,toSkpdId:null,internalReclass:false,namaTujuan:''};
      if(editIdx!==null)db.mut[k][editIdx]=obj;else db.mut[k].push(obj);
    });
    document.getElementById('mtgl').value=tanggalSK;
    document.getElementById('mdok').value=nomorSK;
    editIdx=null;sv();render();return;
  }
  var inputNamaUtama=document.getElementById('mur'),ur=batchItem?batchItem.nama:inputNamaUtama.value.trim(),kodeBarangMutasi=batchItem?batchItem.kodeBarang:(inputNamaUtama.dataset.kodeBarang||''),masterKibMutasi=batchItem?batchItem.masterKib:(inputNamaUtama.dataset.masterKib||''),kodeBarangTujuanMutasi=batchItem?batchItem.kodeBarangTujuan:((document.getElementById('mnamatujuan')||{}).dataset||{}).kodeBarang||'',masterKibTujuanMutasi=batchItem?batchItem.masterKibTujuan:((document.getElementById('mnamatujuan')||{}).dataset||{}).masterKib||'',nilRaw=batchItem?batchItem.nilRaw:(document.getElementById('mnil').value||'0'),nil=Number(nilRaw),jumlahDesimal=(nilRaw.split('.')[1]||'').length,desimal=jumlahDesimal>2?4:2;
  if(!ur||!isFinite(nil)||nil<=0)return alert('Lengkapi nama aset dan nilai mutasi dengan angka yang valid!');
  var masterAsalWajib=masterKibAsalMutasi(k,j);if(masterAsalWajib&&(!kodeBarangMutasi||masterKibMutasi!==masterAsalWajib))return alert('Pilih nama aset dari master '+assetLabel(masterAsalWajib)+' sebelum menyimpan mutasi.');
  if(jumlahDesimal>4)return alert('Nilai mutasi maksimal 4 angka di belakang koma.');
  var tanggalMutasi=isPenghapusan
    ? (document.getElementById('mtanggalSKPenghapusan')?document.getElementById('mtanggalSKPenghapusan').value:'')
    : document.getElementById('mtgl').value;
  if(!tanggalMutasi)return alert(isPenghapusan?'Tanggal SK Penghapusan wajib diisi.':'Tanggal mutasi wajib diisi.');
  var isTransfer=isTransferOut(k,j.l), destId=isTransfer&&document.getElementById('mto')?document.getElementById('mto').value:null;
  if(isTransfer&&(!destId||destId===db.id.skpd))return alert('Pilih SKPD tujuan yang berbeda dari SKPD asal.');
  var isInternal=!!j.internalReclass, targetKey=j.dynamicTarget?(document.getElementById('mtarget')?document.getElementById('mtarget').value:''):j.to;
  if(isInternal&&(!targetKey||targetKey===k))return alert('Kelompok aset tujuan harus berbeda dari kelompok aset asal.');
  var namaTujuan=isInternal?(batchItem?String(batchItem.namaTujuan||'').trim():(document.getElementById('mnamatujuan')?document.getElementById('mnamatujuan').value.trim():'')):'';
  if(isInternal&&!namaTujuan)return alert('Nama aset setelah reklasifikasi wajib diisi.');
  var masterTujuanWajib=isInternal&&isMasterBarangKey(targetKey)?targetKey:'';
  if(masterTujuanWajib&&(!kodeBarangTujuanMutasi||masterKibTujuanMutasi!==masterTujuanWajib))return alert('Pilih nama aset tujuan dari master '+assetLabel(masterTujuanWajib)+' sebelum menyimpan reklasifikasi.');
  var existing=editIdx!==null?db.mut[k][editIdx]:null;
  var txId=isTransfer?(existing&&existing.transferId?existing.transferId:'TRF-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)):null;
  var pihakPemanfaat=document.getElementById('mpihak')?document.getElementById('mpihak').value.trim():(existing&&existing.pihakPemanfaat||'');
  var isHibah=/hibah/i.test(j.l);
  var pihakPemberi=document.getElementById('mpemberi')?document.getElementById('mpemberi').value.trim():(existing&&existing.pihakPemberi||'');
  var nomorSKPenghapusan=document.getElementById('mnomorSKPenghapusan')?document.getElementById('mnomorSKPenghapusan').value.trim():(existing&&existing.nomorSKPenghapusan||'');
  var tanggalSKPenghapusan=document.getElementById('mtanggalSKPenghapusan')?document.getElementById('mtanggalSKPenghapusan').value:(existing&&existing.tanggalSKPenghapusan||'');
  var alasanPenghapusan=document.getElementById('malasanPenghapusan')?document.getElementById('malasanPenghapusan').value:(existing&&existing.alasanPenghapusan||'');
  var jenisDokumenPenghapusan=isPenghapusan?jenisDokumenBuktiPenghapusan(alasanPenghapusan):(existing&&existing.jenisDokumenPenghapusan||'');
  var jenisDokumenPenghapusanLainnya='';
  var nomorDokumenBukti=document.getElementById('mnomorDokumenBukti')?document.getElementById('mnomorDokumenBukti').value.trim():(existing&&existing.nomorDokumenBukti||'');
  var tanggalDokumenBukti=document.getElementById('mtanggalDokumenBukti')?document.getElementById('mtanggalDokumenBukti').value:(existing&&existing.tanggalDokumenBukti||'');
  if(isPenghapusan&&!nomorSKPenghapusan)return alert('Nomor SK Penghapusan wajib diisi.');
  if(isPenghapusan){
    document.getElementById('mtgl').value=tanggalSKPenghapusan;
    document.getElementById('mdok').value=nomorSKPenghapusan;
  }
  if(isPenghapusan&&!tanggalSKPenghapusan)return alert('Tanggal SK Penghapusan wajib diisi.');
  if(isPenghapusan&&!alasanPenghapusan)return alert('Pilih alasan penghapusan.');
  if(isPenghapusan&&!jenisDokumenPenghapusan)return alert('Jenis dokumen bukti tidak dapat ditentukan. Periksa alasan penghapusan.');
  if(isPenghapusan&&!nomorDokumenBukti)return alert('Nomor dokumen bukti penghapusan wajib diisi.');
  if(isPenghapusan&&!tanggalDokumenBukti)return alert('Tanggal dokumen bukti penghapusan wajib diisi.');
  if(isHibah&&!pihakPemberi)return alert('Nama pihak pemberi hibah wajib diisi.');
  if(k==='aset_mp'&&(j.asal==='sewa'||j.asal==='pinjam')&&!pihakPemanfaat){var namaCari=ur.toLowerCase(),jenisPihak=j.asal==='sewa'?/Sewa/i:/Pinjam Pakai/i,kandidatPihak=[];['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f'].forEach(function(sk){(db.mut[sk]||[]).forEach(function(tx){if(tx.to==='aset_mp'&&jenisPihak.test(tx.jns||'')&&String(tx.ur||'').trim().toLowerCase()===namaCari&&tx.pihakPemanfaat)kandidatPihak.push(String(tx.pihakPemanfaat).trim());});});var unikPihak=kandidatPihak.filter(function(v,i,a){return a.indexOf(v)===i;});if(unikPihak.length===1)pihakPemanfaat=unikPihak[0];}
  if(k==='aset_mp'&&j.asal==='sewa'&&!pihakPemanfaat)return alert('Nama penyewa wajib diisi untuk pengembalian aset dari Sewa.');
  var obj={id:existing&&existing.id?existing.id:'MUT-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),transferId:txId,tgl:tanggalMutasi,dok:document.getElementById('mdok').value,ur:ur,jns:j.l,asal:j.asal||null,pihakPemanfaat:pihakPemanfaat,pihakPemberi:pihakPemberi,alasanPenghapusan:isPenghapusan?alasanPenghapusan:null,nomorSKPenghapusan:isPenghapusan?nomorSKPenghapusan:null,tanggalSKPenghapusan:isPenghapusan?tanggalSKPenghapusan:null,jenisDokumenPenghapusan:isPenghapusan?jenisDokumenPenghapusan:null,jenisDokumenPenghapusanLainnya:'',nomorDokumenBukti:isPenghapusan?nomorDokumenBukti:null,tanggalDokumenBukti:isPenghapusan?tanggalDokumenBukti:null,t:j.a==='t'?nil:0,k:j.a==='k'?nil:0,desimal:desimal,nilRaw:nilRaw,to:isInternal?targetKey:(j.to||null),toSkpdId:destId,internalReclass:isInternal,sourceKey:isInternal?k:null,sourceGroup:isInternal?assetLabel(k):null,targetGroup:isInternal?assetLabel(targetKey):null,namaTujuan:namaTujuan,kodeBarang:kodeBarangMutasi||null,masterKib:masterKibMutasi||null,kodeBarangTujuan:kodeBarangTujuanMutasi||null,masterKibTujuan:masterKibTujuanMutasi||null};
  if(existing&&existing.transferId){Object.keys(db.dataSkpd).forEach(function(sid){if(String(sid)===String(db.id.skpd))return;var other=ensureSkpdData(sid).mut[k];for(var q=other.length-1;q>=0;q--)if(other[q].transferId===existing.transferId)other.splice(q,1);});}
  if(editIdx!==null)db.mut[k][editIdx]=obj;else db.mut[k].push(obj);
  if(isTransfer){var dest=ensureSkpdData(destId);dest.mut[k].push({id:obj.id+'-IN',transferId:txId,transferRole:'IN',fromSkpdId:db.id.skpd,tgl:obj.tgl,dok:obj.dok,ur:obj.ur,jns:'Transfer Masuk (Mutasi Antar-SKPD)',t:nil,k:0,desimal:desimal,nilRaw:nilRaw,paired:true});obj.transferRole='OUT';}
  if(batchItem)return obj;
  editIdx=null;sv();render();
};

window.delMut = function(k, i) {
  var item = db.mut[k][i];
  if (!item) return;
  if (item.transferId) {
    Object.keys(db.dataSkpd).forEach(function(sid) {
      var rows = ensureSkpdData(sid).mut[k];
      for (var q=rows.length-1;q>=0;q--) if (rows[q].transferId===item.transferId) rows.splice(q,1);
    });
  } else db.mut[k].splice(i,1);
  sv(); render();
};
function catBox(m, r) {
  var gt={}, gk={};
  r.rows.forEach(function(x){ if(x.t>0) gt[x.jns]=(gt[x.jns]||0)+Number(x.t); if(x.k>0) gk[x.jns]=(gk[x.jns]||0)+Number(x.k); });
  var lt = Object.keys(gt).length ? '<ul>'+Object.keys(gt).map(function(k){return '<li>'+escapeHtmlApp(k)+': Rp '+rp(gt[k])+'</li>';}).join('')+'</ul>' : ' (Nihil)<br>';
  var lk = Object.keys(gk).length ? '<ul>'+Object.keys(gk).map(function(k){return '<li>'+escapeHtmlApp(k)+': Rp '+rp(gk[k])+'</li>';}).join('')+'</ul>' : ' (Nihil)<br>';
  return '<div class="cat"><b>CATATAN MUTASI '+m.nm.toUpperCase()+' (OTOMATIS):</b><br>1. Mutasi Tambah Rp '+rp(r.t)+':'+lt+'2. Mutasi Kurang Rp '+rp(r.k)+':'+lk+
    '<div class="fg" style="margin-top:6px;"><label>Catatan Tambahan (Opsional):</label><input value="'+escapeHtmlApp(db.cat[m.k]||'')+'" onchange="db.cat[\''+m.k+'\']=this.value;sv();"></div></div>';
}

function vAwal() {
  var skpdList = db.skpd || [];
  var isAdmin = !!window.EREKON_CURRENT_USER && window.EREKON_CURRENT_USER.role === 'admin';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  function formatAngka(v) {
    var n = Number(v);
    if (!isFinite(n) || n === 0) return '-';
    return n.toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  var kolom = [
    ['kode', 'KODE'],
    ['nama_satker', 'NAMA SATKER'],
    ['persediaan', 'PERSEDIAAN'],
    ['tanah', 'TANAH'],
    ['peralatan_mesin', 'PERALATAN DAN MESIN'],
    ['gedung_bangunan', 'GEDUNG DAN BANGUNAN'],
    ['jalan_irigasi_jaringan', 'JALAN, IRIGASI DAN JARINGAN'],
    ['aset_tetap_lainnya', 'ASET TETAP LAINNYA'],
    ['konstruksi_dalam_pengerjaan', 'KONSTRUKSI DALAM PENGERJAAN'],
    ['jumlah', 'JUMLAH'],
    ['aset_rb', 'ASET RUSAK BERAT / TIDAK DIKETAHUI'],
    ['aset_tb', 'ASET TIDAK BERWUJUD'],
    ['sewa', 'SEWA'],
    ['pinjam_pakai', 'PINJAM PAKAI'],
    ['pdam', 'PDAM'],
    ['jumlah_aset_lainnya', 'JUMLAH ASET LAINNYA'],
    ['keterangan', 'KETERANGAN']
  ];

  var rows = skpdList.map(function(sk) {
    var awal = ensureSkpdData(sk.id).awal || {};
    var rincianPemanfaatan = Number(awal.sewa || 0) +
      Number(awal.pinjam_pakai || 0) + Number(awal.pdam || 0);
    // Field default dapat sudah ditambahkan pada migrasi data lama; deteksi saldo gabungan dari nilainya.
    var sewaAda = rincianPemanfaatan !== 0 || Number(awal.aset_mp || 0) === 0;

    var jumlah = Number(awal.kib_a || 0) +
      Number(awal.kib_b || 0) +
      Number(awal.kib_c || 0) +
      Number(awal.kib_d || 0) +
      Number(awal.kib_e || 0) +
      Number(awal.kib_f || 0);

    var jumlahLainnya = Number(awal.aset_rb || 0) +
      Number(awal.aset_tb || 0) +
      Number(awal.aset_mp || 0);

    var nilai = {
      kode: sk.kode || '',
      nama_satker: sk.nama || '',
      persediaan: awal.persediaan,
      tanah: awal.kib_a,
      peralatan_mesin: awal.kib_b,
      gedung_bangunan: awal.kib_c,
      jalan_irigasi_jaringan: awal.kib_d,
      aset_tetap_lainnya: awal.kib_e,
      konstruksi_dalam_pengerjaan: awal.kib_f,
      jumlah: jumlah,
      aset_rb: awal.aset_rb,
      aset_tb: awal.aset_tb,
      sewa: sewaAda ? awal.sewa : 0,
      pinjam_pakai: sewaAda ? awal.pinjam_pakai : 0,
      pdam: sewaAda ? awal.pdam : 0,
      jumlah_aset_lainnya: jumlahLainnya,
      keterangan: awal.keterangan || (!sewaAda && Number(awal.aset_mp || 0) !== 0
        ? 'Saldo Aset Dimanfaatkan Pihak Lain lama masih gabungan; rincian Sewa, Pinjam Pakai, dan PDAM belum tersedia.'
        : '')
    };

    return '<tr>' + kolom.map(function(k) {
      var key = k[0];
      var numerik = key !== 'kode' && key !== 'nama_satker' && key !== 'keterangan';
      var v = nilai[key];
      return '<td class="' + (numerik ? 'num' : '') + '">' +
        esc(numerik ? formatAngka(v) : v) +
        '</td>';
    }).join('') + '</tr>';
  }).join('');

  return '<div class="card">' +
    '<div class="ch">' +
      '<h2>Lampiran 1: Saldo Awal BMD</h2>' +
      '<span class="bdg">' + skpdList.length + ' SKPD</span>' +
      (isAdmin ? '<div class="import-tools">' +
        '<button class="btn" onclick="downloadSaldoTemplate()">Unduh Template Excel</button>' +
        '<label class="btn btn-p">Impor Saldo Awal (.xlsx)' +
          '<input type="file" accept=".xlsx,.xls" style="display:none" onchange="importSaldoAwalExcel(event)">' +
        '</label>' +
      '</div>' : '') +
    '</div>' +
    '<p class="hint">Data Saldo Awal seluruh SKPD. Saldo Persediaan ditampilkan di sini, sedangkan mutasi masuk dan keluar Persediaan dikelola melalui menu Aset Lancar.</p>' +
    '</div>' +
    '<div class="card">' +
      '<div class="ch"><h2>Tabel Saldo Awal Seluruh SKPD</h2></div>' +
      '<table class="saldo-table" style="min-width:1900px">' +
        '<thead><tr>' + kolom.map(function(k) {
          return '<th>' + k[1] + '</th>';
        }).join('') + '</tr></thead>' +
        '<tbody>' + (rows || '<tr><td colspan="' + kolom.length + '" class="ctr">Belum ada data Master SKPD.</td></tr>') + '</tbody>' +
      '</table>' +
    '</div>';
}
function vSaldoSimda() {
  var isAdmin = !!window.EREKON_CURRENT_USER && window.EREKON_CURRENT_USER.role === 'admin';
  var rows = db.simda && Array.isArray(db.simda.rows)
    ? db.simda.rows
    : [];
  var rowsMasterOnly = rows.filter(function(row) { return row && row.masterOnly === true; }).length;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  
  function formatAngkaSimda(v) {
  var n = Number(v);

  if (!isFinite(n) || n === 0) return '-';

  return n.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}


  var kolom = [
    ['kode', 'KODE'],
    ['nama_satker', 'NAMA SATKER'],
    ['tanah', 'TANAH'],
    ['peralatan_mesin', 'PERALATAN DAN MESIN'],
    ['gedung_bangunan', 'GEDUNG DAN BANGUNAN'],
    ['jalan_irigasi_jaringan', 'JALAN, IRIGASI DAN JARINGAN'],
    ['aset_tetap_lainnya', 'ASET TETAP LAINNYA'],
    ['konstruksi_dalam_pengerjaan', 'KONSTRUKSI DALAM PENGERJAAN'],
    ['jumlah', 'JUMLAH'],
    ['aset_rb', 'ASET RUSAK BERAT / TIDAK DIKETAHUI'],
    ['aset_tb', 'ASET TIDAK BERWUJUD'],
    ['sewa', 'SEWA'],
    ['pinjam_pakai', 'PINJAM PAKAI'],
    ['pdam', 'PDAM'],
    ['jumlah_aset_lainnya', 'JUMLAH ASET LAINNYA'],
    ['keterangan', 'KETERANGAN']
  ];

  var html = `
    <div class="card">
      <div class="ch">
        <h2>Saldo Akhir SIMDA</h2>
        <span class="bdg">${rows.length} SKPD</span>
      </div>

      <p class="hint">
        Data saldo akhir dari SIMDA untuk seluruh SKPD.
        Data ini disimpan secara global dan tidak mengikuti pilihan SKPD aktif.
        ${rowsMasterOnly ? rowsMasterOnly + ' baris baru hanya memuat identitas dari Master SKPD; nilainya belum dianggap sebagai hasil impor SIMDA.' : ''}
      </p>

          ${isAdmin ? `<div class="import-tools" style="margin:14px 0">
      <label class="btn btn-ok">
        Impor Excel SIMDA
        <input type="file" accept=".xlsx,.xls"
          style="display:none"
          onchange="importSimdaExcel(event)">
      </label>

  <button class="btn btn-er" onclick="hapusSimda()">
    Hapus Data SIMDA
  </button>
</div>` : ''}

      <p class="hint">
        Nama file: ${esc(db.simda.fileName || 'Belum ada file')}
        ${db.simda.importedAt ? ' | Diimpor: ' + esc(db.simda.importedAt) : ''}
      </p>
    </div>

    <div class="card">
      <div class="ch">
        <h2>Tabel Saldo Akhir SIMDA Seluruh SKPD</h2>
      </div>

      <table class="saldo-table" style="min-width:1900px">
          <thead>
            <tr>
              ${kolom.map(function(k) {
                return '<th>' + k[1] + '</th>';
              }).join('')}
            </tr>
          </thead>
          <tbody>
            ${
              rows.length
              ? rows.map(function(r) {
                  return '<tr>' + kolom.map(function(k) {
                    var v = r[k[0]];
                    var numerik = k[0] !== 'kode' &&
                      k[0] !== 'nama_satker' &&
                      k[0] !== 'keterangan';

                    return '<td class="' + (numerik ? 'num' : '') + '">' +
                      esc(numerik ? formatAngkaSimda(v) : v) +
                      '</td>';
                  }).join('') + '</tr>';
                }).join('')
              : '<tr><td colspan="' + kolom.length +
                '" class="ctr">Belum ada data SIMDA. Silakan impor file Excel.</td></tr>'
            }
          </tbody>
      </table>
    </div>
  `;

  return html;
}


function vAkhir() {
  var t1=0,t2=0,t3=0,t4=0,t5=0,t6=0;
  var activeSkpd = (db.skpd || []).find(function(sk) { return String(sk.id) === String(db.id.skpd); });
  var activeSimdaRow = activeSkpd && db.simda && Array.isArray(db.simda.rows)
    ? db.simda.rows.find(function(row) { return String(row.kode || '').trim() === String(activeSkpd.kode || '').trim(); })
    : null;
  var simdaImported = !!activeSimdaRow && activeSimdaRow.masterOnly !== true;
  var trs = AKUN.map(function(a){
    var r=rekap(a.k);
    var simdaTersedia = saldoSimda(a.k) !== null;
    t1+=r.aw; t2+=r.t; t3+=r.k; t4+=r.ap; t5+=r.ag; t6+=r.sel;
    return '<tr><td class="ctr"><b>'+a.kd+'</b></td><td>'+a.nm+'</td><td class="num">'+rp(r.aw)+'</td><td class="num">'+rp(r.t)+'</td><td class="num">'+rp(r.k)+'</td><td class="num"><b>'+rp(r.ap)+'</b></td>' +
      '<td><input type="number" class="num" value="'+r.ag+'" '+(simdaTersedia?'readonly title="Nilai mengikuti data impor SIMDA"':'onchange="db.peng[\''+a.k+'\']=Number(this.value||0);sv();render();"')+'></td>' +
      '<td class="num" style="color:'+(r.sel===0?'var(--ok)':'var(--er)')+'"><b>'+rp(r.sel)+'</b></td>' +
      '<td style="font-size:8.5pt;">'+(r.sel!==0?'Cek SIMDA':'')+'</td></tr>';
  }).join('');
  var isAdmin = !!window.EREKON_CURRENT_USER && window.EREKON_CURRENT_USER.role === 'admin';
  return '<div class="card saldo-rekon-card"><div class="ch"><h2>Lampiran 2: Saldo Akhir & Rekon</h2>'+(isAdmin && !simdaImported?'<button class="btn btn-ok" onclick="AKUN.forEach(function(a){db.peng[a.k]=rekap(a.k).ap;});sv();render();">Samakan Pengelola = Pengguna</button>':'')+'</div>' +
    '<table class="saldo-table"><thead><tr><th>Kode</th><th>Akun</th><th>Awal</th><th>Tambah</th><th>Kurang</th><th>Akhir Pengguna</th><th>Akhir Pengelola</th><th>Selisih</th><th>Ket</th></tr></thead><tbody>'+trs+'</tbody>' +
    '<tfoot><tr style="font-weight:bold;"><td colspan="2" class="num">TOTAL</td><td class="num">'+rp(t1)+'</td><td class="num">'+rp(t2)+'</td><td class="num">'+rp(t3)+'</td><td class="num">'+rp(t4)+'</td><td class="num">'+rp(t5)+'</td><td class="num">'+rp(t6)+'</td><td></td></tr></tfoot></table></div>';
}

function vSkpd() {
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[c];
    });
  }

  var trs = db.skpd.map(function(s, i) {
    // Mendukung data SKPD lama yang belum memiliki kode
    s.kode = s.kode || '';

    return '<tr>' +
      '<td style="width:90px;min-width:90px"><input style="width:75px;text-align:center;padding:6px 4px" value="' + esc(s.kode) + '" onchange="ubahKodeSkpd(' + i + ',this.value)"></td>' +
      '<td><input value="' + esc(s.nama) + '" onchange="ubahNamaSkpd(' + i + ',this.value)"></td>' +
      '<td><input value="' + esc(s.ka) + '" onchange="db.skpd[' + i + '].ka=this.value;sv();"></td>' +
      '<td><input value="' + esc(s.kaNip) + '" onchange="db.skpd[' + i + '].kaNip=this.value;sv();"></td>' +
      '<td><input placeholder="Pangkat/Gol" value="' + esc(s.kaGol||'') + '" onchange="db.skpd[' + i + '].kaGol=this.value;sv();"></td>' +
      '<td><input value="' + esc(s.pb) + '" onchange="db.skpd[' + i + '].pb=this.value;sv();"></td>' +
      '<td><input value="' + esc(s.pbNip) + '" onchange="db.skpd[' + i + '].pbNip=this.value;sv();"></td>' +
      '</tr>';
  }).join('');

  return '<div class="card">' +
    '<div class="ch">' +
      '<h2>Master SKPD</h2>' +
      '<div class="import-tools">' +
        '<button class="btn" onclick="downloadSkpdTemplate()">Unduh Template Excel</button>' +
        '<label class="btn btn-p">Impor Master SKPD (.xlsx)' +
          '<input type="file" accept=".xlsx,.xls" style="display:none" onchange="importMasterSkpdExcel(event)">' +
        '</label>' +
      '</div>' +
    '</div>' +
    '<p class="hint">Kode Satker wajib diisi dan harus unik. Kode ini digunakan untuk menghubungkan Master SKPD, Saldo Awal, dan Saldo Akhir SIMDA.</p>' +
    '<div class="table-scroll master-skpd-scroll"><table class="master-skpd-table"><thead><tr>' +
      '<th>Kode Satker</th>' +
      '<th>Nama SKPD</th>' +
      '<th>Kepala SKPD</th>' +
      '<th>NIP Kepala</th>' +
      '<th>Pangkat/Gol Kepala</th>' +
      '<th>Pengurus Barang</th>' +
      '<th>NIP Pengurus</th>' +
    '</tr></thead><tbody>' + trs + '</tbody></table></div>' +
  '</div>';
}

window.ubahKodeSkpd = function(index, value) {
  var sk = db.skpd[index];
  if (!sk) return;
  var kode = String(value == null ? '' : value).trim();
  if (!kode) {
    alert('Kode Satker wajib diisi.');
    render();
    return;
  }
  var duplikat = db.skpd.some(function(item, i) {
    return i !== index && String(item.kode || '').trim() === kode;
  });
  if (duplikat) {
    alert('Kode Satker ' + kode + ' sudah digunakan SKPD lain.');
    render();
    return;
  }

  var kodeLama = String(sk.kode || '').trim();
  sk.kode = kode;
  var rows = db.simda && Array.isArray(db.simda.rows) ? db.simda.rows : [];
  var row = rows.find(function(item) {
    return String(item.kode || '').trim() === kodeLama;
  });
  if (row) {
    row.kode = kode;
    row.nama_satker = sk.nama;
  } else {
    rows.push({
      masterOnly: true, kode: kode, nama_satker: sk.nama,
      tanah: 0, peralatan_mesin: 0, gedung_bangunan: 0,
      jalan_irigasi_jaringan: 0, aset_tetap_lainnya: 0,
      konstruksi_dalam_pengerjaan: 0, jumlah: 0, aset_rb: 0,
      aset_tb: 0, sewa: 0, pinjam_pakai: 0, pdam: 0,
      jumlah_aset_lainnya: 0, keterangan: ''
    });
  }
  db.simda.rows = rows;
  sv();
  render();
};

window.ubahNamaSkpd = function(index, value) {
  var sk = db.skpd[index];
  if (!sk) return;
  var nama = String(value == null ? '' : value).trim();
  if (!nama) {
    alert('Nama SKPD wajib diisi.');
    render();
    return;
  }
  sk.nama = nama;
  var kode = String(sk.kode || '').trim();
  var rows = db.simda && Array.isArray(db.simda.rows) ? db.simda.rows : [];
  var row = rows.find(function(item) {
    return String(item.kode || '').trim() === kode;
  });
  if (row) row.nama_satker = sk.nama;
  sv();
  render();
};

function normHeader(v){return String(v||'').toLowerCase().replace(/[\s_\-().]/g,'').replace(/nip/g,'nip');}
function excelRows(file, callback){
  if(typeof XLSX==='undefined')return alert('Komponen pembaca Excel belum termuat. Periksa koneksi internet lalu muat ulang aplikasi.');
  var reader=new FileReader();
  reader.onload=function(e){try{var wb=XLSX.read(e.target.result,{type:'array'});var sh=wb.Sheets[wb.SheetNames[0]];callback(XLSX.utils.sheet_to_json(sh,{defval:''}));}catch(err){alert('File Excel tidak dapat dibaca: '+err.message);}};
  reader.onerror=function(){alert('File Excel gagal dibaca.');};
  reader.readAsArrayBuffer(file);
}
function downloadWorkbook(name, headers, rows, sheetName){
  if(typeof XLSX==='undefined')return alert('Komponen Excel belum termuat.');
  var ws=XLSX.utils.aoa_to_sheet([headers].concat(rows));var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,sheetName||'Data');XLSX.writeFile(wb,name);
}

// Helper bersama untuk impor Excel Saldo Awal dan Saldo Akhir SIMDA.
function normalisasiHeaderExcel(v) {
  return String(v == null ? '' : v)
    .toLowerCase()
    .replace(/[\s_\-()./]/g, '')
    .replace(/[^a-z0-9]/g, '');
}
function angkaExcelValue(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number(v.toFixed(4));
  var s = String(v).trim();
  if (!s) return 0;
  if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
  var n = Number(s);
  if (!isFinite(n)) throw new Error('Nilai angka tidak valid: "' + s + '". Periksa kolom nominal pada Excel.');
  return Number(n.toFixed(4));
}
function ambilExcelValue(row, daftarNama) {
  var kunci = Object.keys(row);
  for (var i = 0; i < daftarNama.length; i++) {
    var target = normalisasiHeaderExcel(daftarNama[i]);
    for (var j = 0; j < kunci.length; j++) {
      if (normalisasiHeaderExcel(kunci[j]) === target) return row[kunci[j]];
    }
  }
  return 0;
}
function normalisasiKodeSatker(v) {
  return String(v == null ? '' : v).trim().replace(/\.0$/, '');
}
function validasiKelengkapanExcel(kodeTerpakai, kodeMaster) {
  var belumAda = Object.keys(kodeMaster).filter(function(kode) {
    return !kodeTerpakai[kode];
  });
  if (belumAda.length) {
    throw new Error('Impor dibatalkan. File belum memuat seluruh SKPD. ' +
      'Kode yang belum ada: ' + belumAda.join(', '));
  }
}

// =====================================================
// IMPOR DATA SALDO AKHIR SIMDA
// =====================================================

window.importSimdaExcel = function(event) {
  var file = event.target.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined') {
    alert('Komponen pembaca Excel belum termuat.');
    event.target.value = '';
    return;
  }

  function validasiKolom(data) {
    var tersedia = {};
    Object.keys(data[0] || {}).forEach(function(k) {
      tersedia[normalisasiHeaderExcel(k)] = true;
    });

    var wajib = [
      ['Kode', 'Kode Satker'],
      ['NAMA SATKER', 'Nama Satker'],
      ['TANAH'],
      ['PERALATAN DAN MESIN'],
      ['GEDUNG DAN BANGUNAN'],
      ['JALAN, IRIGASI DAN JARINGAN'],
      ['ASET TETAP LAINNYA'],
      ['KONTRUKSI DALAM PENGERJAAN', 'KONSTRUKSI DALAM PENGERJAAN'],
      ['JUMLAH', 'JUMLAH ASET TETAP'],
      ['Aset Rusak Berat/Tidak diketahui Keberadaan', 'ASET RUSAK BERAT'],
      ['Aset Tidak Berwujud', 'ASET TIDAK BERWUJUD'],
      ['SEWA'],
      ['PINJAM PAKAI'],
      ['PDAM'],
      ['JUMLAH ASET LAINNYA'],
      ['KETERANGAN']
    ];

    var kurang = wajib.filter(function(alternatif) {
      return !alternatif.some(function(n) {
        return tersedia[normalisasiHeaderExcel(n)];
      });
    }).map(function(alternatif) {
      return alternatif[0];
    });

    if (kurang.length) {
      throw new Error('Kolom wajib tidak ditemukan: ' + kurang.join(', ') +
        '. Gunakan file Excel sesuai format template.');
    }
  }

  var reader = new FileReader();

  reader.onload = function(e) {
    try {
      var wb = XLSX.read(e.target.result, {
        type: 'array'
      });

      var sh = wb.Sheets[wb.SheetNames[0]];

      var data = XLSX.utils.sheet_to_json(sh, {
        defval: '',
        raw: true
      });

      if (!data.length) {
        alert('File Excel tidak memiliki data.');
        return;
      }

      validasiKolom(data);

      var hasil = [];
      var kodeTerpakai = {};
      var kodeMaster = {};

      (db.skpd || []).forEach(function(s) {
        var kode = normalisasiKodeSatker(s.kode);
        if (kode) kodeMaster[kode] = s;
      });

      var kodeTidakDikenal = [];

      data.forEach(function(r) {
        var kode = normalisasiKodeSatker(
          ambilExcelValue(r, ['Kode', 'Kode Satker'])
        );

        var nama = String(
          ambilExcelValue(r, ['NAMA SATKER', 'Nama Satker']) || ''
        ).trim();

        if (!kode) return;

        // Abaikan baris JUMLAH / TOTAL
        if (/^(jumlah|total)$/i.test(nama)) return;

        if (!kodeMaster[kode]) {
          kodeTidakDikenal.push(kode + ' - ' + nama);
          return;
        }

        if (kodeTerpakai[kode]) {
          throw new Error(
            'Kode Satker duplikat ditemukan: ' + kode
          );
        }

        kodeTerpakai[kode] = true;

        hasil.push({
          kode: kode,
          // Nama SKPD mengikuti Master SKPD agar kedua tabel selalu konsisten.
          nama_satker: kodeMaster[kode].nama,

          tanah: angkaExcelValue(
            ambilExcelValue(r, ['TANAH'])
          ),

          peralatan_mesin: angkaExcelValue(
            ambilExcelValue(r, ['PERALATAN DAN MESIN'])
          ),

          gedung_bangunan: angkaExcelValue(
            ambilExcelValue(r, ['GEDUNG DAN BANGUNAN'])
          ),

          jalan_irigasi_jaringan: angkaExcelValue(
            ambilExcelValue(r, ['JALAN, IRIGASI DAN JARINGAN'])
          ),

          aset_tetap_lainnya: angkaExcelValue(
            ambilExcelValue(r, ['ASET TETAP LAINNYA'])
          ),

          konstruksi_dalam_pengerjaan: angkaExcelValue(
            ambilExcelValue(r, [
              'KONTRUKSI DALAM PENGERJAAN',
              'KONSTRUKSI DALAM PENGERJAAN'
            ])
          ),

          jumlah: angkaExcelValue(
            ambilExcelValue(r, ['JUMLAH', 'JUMLAH ASET TETAP'])
          ),

          aset_rb: angkaExcelValue(
            ambilExcelValue(r, [
              'Aset Rusak Berat/Tidak diketahui Keberadaan',
              'ASET RUSAK BERAT'
            ])
          ),

          aset_tb: angkaExcelValue(
            ambilExcelValue(r, ['Aset Tidak Berwujud'])
          ),

          sewa: angkaExcelValue(
            ambilExcelValue(r, ['SEWA'])
          ),

          pinjam_pakai: angkaExcelValue(
            ambilExcelValue(r, ['PINJAM PAKAI'])
          ),

          pdam: angkaExcelValue(
            ambilExcelValue(r, ['PDAM'])
          ),

          jumlah_aset_lainnya: angkaExcelValue(
            ambilExcelValue(r, ['JUMLAH ASET LAINNYA'])
          ),

          keterangan: String(
            ambilExcelValue(r, ['KETERANGAN']) || ''
          ).trim()
        });
      });

      if (kodeTidakDikenal.length) {
        alert(
          'Impor dibatalkan. Kode Satker berikut tidak ditemukan ' +
          'dalam Master SKPD:\n\n' +
          kodeTidakDikenal.join('\n')
        );
        return;
      }

      validasiKelengkapanExcel(kodeTerpakai, kodeMaster);

      if (!hasil.length) {
        alert('Tidak ada data SIMDA yang dapat diimpor.');
        return;
      }

      if (!confirm(
        'Impor ' + hasil.length +
        ' data Saldo Akhir SIMDA?\n\n' +
        'Data SIMDA yang tersimpan sebelumnya akan diganti.'
      )) {
        return;
      }

      db.simda = {
        rows: hasil,
        fileName: file.name,
        importedAt: new Date().toISOString()
      };

      sv();
      render();

      alert(
        'Impor Saldo Akhir SIMDA berhasil.\n' +
        'Jumlah SKPD: ' + hasil.length
      );

    } catch (err) {
      alert('Gagal mengimpor Excel SIMDA: ' + err.message);
    } finally {
      event.target.value = '';
    }
  };

  reader.onerror = function() {
    alert('File Excel gagal dibaca.');
    event.target.value = '';
  };

  reader.readAsArrayBuffer(file);
};


// =====================================================
// HAPUS DATA SALDO AKHIR SIMDA
// =====================================================

window.hapusSimda = function() {
  if (!window.EREKON_CURRENT_USER || window.EREKON_CURRENT_USER.role !== 'admin') {
    alert('Hanya administrator yang dapat menghapus data Saldo Akhir SIMDA.');
    return;
  }
  var rows = db.simda && Array.isArray(db.simda.rows)
    ? db.simda.rows
    : [];

  var adaSaldoImpor = rows.some(function(row) { return row && row.masterOnly !== true; });
  if (!adaSaldoImpor) {
    alert('Belum ada saldo SIMDA hasil impor. Identitas Kode dan Nama SKPD tetap ditampilkan dari Master SKPD.');
    return;
  }

  if (!confirm(
    'Yakin ingin menghapus seluruh saldo hasil impor SIMDA? Baris identitas Kode dan Nama SKPD dari Master tetap dipertahankan.'
  )) return;

  if (typeof window.EREKON_ADMIN_CLEAR_SIMDA !== 'function') {
    alert('Fitur penghapusan SIMDA belum siap. Muat ulang aplikasi dan coba kembali.');
    return;
  }

  window.EREKON_ADMIN_CLEAR_SIMDA(function(result) {
    db.simda = {
      rows: result && Array.isArray(result.rows) ? result.rows : [],
      fileName: '',
      importedAt: null
    };
    render();
    alert('Saldo hasil impor SIMDA berhasil dihapus. Baris Kode dan Nama SKPD tetap tersedia.');
  }, function(err) {
    alert('Data SIMDA tidak dihapus: ' + (err && err.message ? err.message : 'permintaan gagal.'));
  });
};



window.downloadSaldoTemplate = function() {
  var rows = [];

  (db.skpd || []).forEach(function(sk) {
    rows.push([
      String(sk.kode || ''),
      sk.nama || '',
      0, // Persediaan
      0, // Tanah
      0, // Peralatan dan Mesin
      0, // Gedung dan Bangunan
      0, // Jalan, Irigasi dan Jaringan
      0, // Aset Tetap Lainnya
      0, // Konstruksi Dalam Pengerjaan
      0, // Jumlah
      0, // Aset Rusak Berat
      0, // Aset Tidak Berwujud
      0, // Sewa
      0, // Pinjam Pakai
      0, // PDAM
      0, // Jumlah Aset Lainnya
      '' // Keterangan
    ]);
  });

  downloadWorkbook(
    'Template_Impor_Saldo_Awal_Seluruh_SKPD.xlsx',
    [
      'Kode',
      'NAMA SATKER',
      'PERSEDIAAN',
      'TANAH',
      'PERALATAN DAN MESIN',
      'GEDUNG DAN BANGUNAN',
      'JALAN, IRIGASI DAN JARINGAN',
      'ASET TETAP LAINNYA',
      'KONTRUKSI DALAM PENGERJAAN',
      'JUMLAH',
      'Aset Rusak Berat/Tidak diketahui Keberadaan',
      'Aset Tidak Berwujud',
      'SEWA',
      'PINJAM PAKAI',
      'PDAM',
      'JUMLAH ASET LAINNYA',
      'KETERANGAN'
    ],
    rows,
    'Saldo Awal'
  );
};



window.importSaldoAwalExcel = function(event) {
  var file = event.target.files && event.target.files[0];
  if (!file) return;

  if (typeof XLSX === 'undefined') {
    alert('Komponen pembaca Excel belum termuat.');
    event.target.value = '';
    return;
  }

  function validasiKolom(data) {
    var tersedia = {};
    Object.keys(data[0] || {}).forEach(function(k) {
      tersedia[normalisasiHeaderExcel(k)] = true;
    });

    var wajib = [
      ['Kode', 'Kode Satker'],
      ['NAMA SATKER', 'Nama Satker'],
      ['TANAH'],
      ['PERALATAN DAN MESIN'],
      ['GEDUNG DAN BANGUNAN'],
      ['JALAN, IRIGASI DAN JARINGAN'],
      ['ASET TETAP LAINNYA'],
      ['KONTRUKSI DALAM PENGERJAAN', 'KONSTRUKSI DALAM PENGERJAAN'],
      ['Aset Rusak Berat/Tidak diketahui Keberadaan', 'ASET RUSAK BERAT'],
      ['Aset Tidak Berwujud', 'ASET TIDAK BERWUJUD'],
      ['SEWA'],
      ['PINJAM PAKAI'],
      ['PDAM'],
      ['KETERANGAN']
    ];

    var kurang = wajib.filter(function(alternatif) {
      return !alternatif.some(function(n) {
        return tersedia[normalisasiHeaderExcel(n)];
      });
    }).map(function(alternatif) {
      return alternatif[0];
    });

    if (kurang.length) {
      throw new Error('Kolom wajib tidak ditemukan: ' + kurang.join(', ') +
        '. Gunakan file Excel sesuai format template.');
    }
  }

  var reader = new FileReader();

  reader.onload = function(e) {
    try {
      var wb = XLSX.read(e.target.result, {
        type: 'array'
      });

      var sh = wb.Sheets[wb.SheetNames[0]];

      var data = XLSX.utils.sheet_to_json(sh, {
        defval: '',
        raw: true
      });

      if (!data.length) {
        alert('File Excel tidak memiliki data.');
        return;
      }

      validasiKolom(data);
      var adaKolomPersediaan = Object.keys(data[0] || {}).some(function(k) {
        return normalisasiHeaderExcel(k) === normalisasiHeaderExcel('PERSEDIAAN');
      });

      var kodeMaster = {};
      var kodeTerpakai = {};
      var hasil = [];
      var kodeTidakDikenal = [];

      (db.skpd || []).forEach(function(sk) {
        var kode = normalisasiKodeSatker(sk.kode);
        if (kode) kodeMaster[kode] = sk;
      });

      data.forEach(function(r) {
        var kode = normalisasiKodeSatker(
          ambilExcelValue(r, ['Kode', 'Kode Satker'])
        );

        var nama = String(
          ambilExcelValue(r, ['NAMA SATKER', 'Nama Satker']) || ''
        ).trim();

        if (!kode || !nama) return;

        if (/^(jumlah|total)$/i.test(nama)) return;

        var sk = kodeMaster[kode];

        if (!sk) {
          kodeTidakDikenal.push(kode + ' - ' + nama);
          return;
        }

        if (kodeTerpakai[kode]) {
          throw new Error(
            'Kode Satker duplikat ditemukan: ' + kode
          );
        }

        kodeTerpakai[kode] = true;

        var sewa = angkaExcelValue(
          ambilExcelValue(r, ['SEWA'])
        );

        var pinjamPakai = angkaExcelValue(
          ambilExcelValue(r, ['PINJAM PAKAI'])
        );

        var pdam = angkaExcelValue(
          ambilExcelValue(r, ['PDAM'])
        );

        hasil.push({
          sid: sk.id,
          persediaan: adaKolomPersediaan ? angkaExcelValue(ambilExcelValue(r, ['PERSEDIAAN'])) : null,

          kib_a: angkaExcelValue(ambilExcelValue(r, ['TANAH'])),

          kib_b: angkaExcelValue(
            ambilExcelValue(r, ['PERALATAN DAN MESIN'])
          ),

          kib_c: angkaExcelValue(
            ambilExcelValue(r, ['GEDUNG DAN BANGUNAN'])
          ),

          kib_d: angkaExcelValue(
            ambilExcelValue(r, ['JALAN, IRIGASI DAN JARINGAN'])
          ),

          kib_e: angkaExcelValue(
            ambilExcelValue(r, ['ASET TETAP LAINNYA'])
          ),

          kib_f: angkaExcelValue(
            ambilExcelValue(r, [
              'KONTRUKSI DALAM PENGERJAAN',
              'KONSTRUKSI DALAM PENGERJAAN'
            ])
          ),

          aset_rb: angkaExcelValue(
            ambilExcelValue(r, [
              'Aset Rusak Berat/Tidak diketahui Keberadaan',
              'ASET RUSAK BERAT'
            ])
          ),

          aset_tb: angkaExcelValue(
            ambilExcelValue(r, ['ASET TIDAK BERWUJUD'])
          ),

          sewa: sewa,
          pinjam_pakai: pinjamPakai,
          pdam: pdam,
          aset_mp: sewa + pinjamPakai + pdam,
          keterangan: String(ambilExcelValue(r, ['KETERANGAN']) || '').trim()
        });
      });

      if (kodeTidakDikenal.length) {
        alert(
          'Impor dibatalkan. Kode Satker berikut tidak ditemukan ' +
          'dalam Master SKPD:\n\n' +
          kodeTidakDikenal.join('\n')
        );
        return;
      }

      validasiKelengkapanExcel(kodeTerpakai, kodeMaster);

      if (!hasil.length) {
        alert('Tidak ada data Saldo Awal yang dapat diimpor.');
        return;
      }

      if (!confirm(
        'Impor ' + hasil.length +
        ' SKPD ke Saldo Awal?\n\n' +
        'Data Saldo Awal pada akun yang diimpor akan diganti.\n' +
        (adaKolomPersediaan ? 'Saldo Persediaan juga akan diperbarui.' : 'File tanpa kolom PERSEDIAAN tidak akan mengubah saldo Persediaan.')
      )) return;

      hasil.forEach(function(x) {
        var awal = ensureSkpdData(x.sid).awal;
        if (x.persediaan !== null) awal.persediaan = x.persediaan;

        awal.kib_a = x.kib_a;
        awal.kib_b = x.kib_b;
        awal.kib_c = x.kib_c;
        awal.kib_d = x.kib_d;
        awal.kib_e = x.kib_e;
        awal.kib_f = x.kib_f;
        awal.aset_rb = x.aset_rb;
        awal.aset_tb = x.aset_tb;
        awal.sewa = x.sewa;
        awal.pinjam_pakai = x.pinjam_pakai;
        awal.pdam = x.pdam;
        awal.aset_mp = x.aset_mp;
        awal.keterangan = x.keterangan;
      });

      sv();
      render();

      alert(
        'Impor Saldo Awal berhasil.\n' +
        'Jumlah SKPD: ' + hasil.length
      );

    } catch (err) {
      alert('Gagal mengimpor Excel Saldo Awal: ' + err.message);
    } finally {
      event.target.value = '';
    }
  };

  reader.onerror = function() {
    alert('File Excel gagal dibaca.');
    event.target.value = '';
  };

  reader.readAsArrayBuffer(file);
};


window.downloadSkpdTemplate = function() {
  downloadWorkbook(
    'Template_Master_SKPD.xlsx',
    ['Kode Satker', 'Nama SKPD', 'Kepala SKPD', 'NIP Kepala', 'Pangkat/Gol Kepala', 'Pengurus Barang', 'NIP Pengurus'],
    [],
    'Master SKPD'
  );
};


window.importMasterSkpdExcel = function(ev) {
  var f = ev.target.files && ev.target.files[0];
  if (!f) return;
  ev.target.value = '';

  excelRows(f, function(rows) {
    if (!rows.length) {
      alert('File Excel tidak berisi data.');
      return;
    }

    var map = {};
    Object.keys(rows[0]).forEach(function(n) {
      map[normalisasiHeaderExcel(n)] = n;
    });

    var hKode = map.kodesatker || map.kode;
    var hNama = map.namaskpd || map.skpd;
    var hKa = map.kepalaskpd || map.kepala;
    var hNip = map.nipkepala || map.nip;
    var hKaGol = map.pangkatgolkepala || map.golkepala || map.pangkatgolongankepala;
    var hPb = map.pengurusbarang || map.pengurus;
    var hPbNip = map.nippengurus || map.nippengurusbarang;

    if (!hKode || !hNama || !hKa || !hNip || !hPb || !hPbNip) {
      alert('Kolom wajib tidak lengkap. Gunakan template Master SKPD terbaru.');
      return;
    }

    var valid = [];
    var errors = [];
    var kodeDipakai = {};

    rows.forEach(function(row, i) {
      var kode = normalisasiKodeSatker(row[hKode]);
      var nama = String(row[hNama] || '').trim();

      if (!kode) {
        errors.push('Baris ' + (i + 2) + ': Kode Satker kosong.');
      } else if (!nama) {
        errors.push('Baris ' + (i + 2) + ': Nama SKPD kosong.');
      } else if (kodeDipakai[kode]) {
        errors.push('Baris ' + (i + 2) + ': Kode Satker duplikat (' + kode + ').');
      } else {
        kodeDipakai[kode] = true;
        valid.push({
          kode: kode,
          nama: nama,
          ka: String(row[hKa] || '').trim(),
          kaNip: String(row[hNip] || '').trim(),
          kaGol: hKaGol ? String(row[hKaGol] || '').trim() : null,
          pb: String(row[hPb] || '').trim(),
          pbNip: String(row[hPbNip] || '').trim()
        });
      }
    });

    if (errors.length) {
      alert('Impor dibatalkan:\n' + errors.slice(0, 12).join('\n'));
      return;
    }
    if (!valid.length) {
      alert('Tidak ada data SKPD yang dapat diimpor. Master SKPD lama tidak diubah.');
      return;
    }

    valid.sort(function(a, b) {
      return a.kode.localeCompare(b.kode, 'id', {
        numeric: true,
        sensitivity: 'base'
      });
    });

    // Gabungkan berdasarkan Kode Satker; jangan menghapus SKPD atau data rekonsiliasinya.
    var lama = db.skpd || [];
    var baru = lama.map(function(sk) { return Object.assign({}, sk); });
    var jumlahDiperbarui = 0;
    var jumlahDitambahkan = 0;

    valid.forEach(function(x) {
      var indexLama = baru.findIndex(function(sk) {
        return normalisasiKodeSatker(sk.kode) === x.kode;
      });

      if (indexLama >= 0) {
        var existing = baru[indexLama];
        existing.nama = x.nama;
        existing.ka = x.ka;
        existing.kaNip = x.kaNip;
        if (hKaGol) existing.kaGol = x.kaGol;
        existing.pb = x.pb;
        existing.pbNip = x.pbNip;
        baru[indexLama] = existing;
        jumlahDiperbarui++;
      } else {
        baru.push({
          id: 's' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
          kode: x.kode,
          nama: x.nama,
          ka: x.ka,
          kaNip: x.kaNip,
          kaGol: x.kaGol || '',
          pb: x.pb,
          pbNip: x.pbNip
        });
        jumlahDitambahkan++;
      }
    });

    var jumlahDipertahankan = lama.length - jumlahDiperbarui;
    if (!confirm(
      'GABUNGKAN DATA MASTER SKPD DARI EXCEL?\n\n' +
      'SKPD diperbarui: ' + jumlahDiperbarui + '\n' +
      'SKPD baru ditambahkan: ' + jumlahDitambahkan + '\n' +
      'SKPD lama di luar file Excel: ' + jumlahDipertahankan + '\n\n' +
      'SKPD yang tidak tercantum dalam Excel TIDAK akan dihapus.\n' +
      'Seluruh data rekonsiliasi dan riwayat mutasi tetap dipertahankan.\n' +
      'Untuk Kode Satker yang sama, identitas diperbarui dari Excel.\n\n' +
      'Lanjutkan?'
    )) return;

    var idAktifLama = db.id.skpd;
    db.skpd = baru;

    // Sinkronkan identitas ke SIMDA; saldo untuk Kode Satker yang sama tetap dipertahankan.
    var simdaLama = db.simda && Array.isArray(db.simda.rows) ? db.simda.rows : [];
    var simdaByKode = {};
    simdaLama.forEach(function(row) {
      var kode = normalisasiKodeSatker(row.kode);
      if (kode) simdaByKode[kode] = row;
    });

    db.simda = db.simda || {};
    db.simda.rows = baru.map(function(sk) {
      var kode = normalisasiKodeSatker(sk.kode);
      var lamaSimda = simdaByKode[kode] || {};
      return Object.assign({
        masterOnly: true, kode: sk.kode, nama_satker: sk.nama,
        tanah: 0, peralatan_mesin: 0, gedung_bangunan: 0,
        jalan_irigasi_jaringan: 0, aset_tetap_lainnya: 0,
        konstruksi_dalam_pengerjaan: 0, jumlah: 0, aset_rb: 0,
        aset_tb: 0, sewa: 0, pinjam_pakai: 0, pdam: 0,
        jumlah_aset_lainnya: 0, keterangan: ''
      }, lamaSimda, { kode: sk.kode, nama_satker: sk.nama });
    });

    // Data rekonsiliasi lama tidak disentuh; siapkan ruang data hanya untuk SKPD baru.
    baru.forEach(function(sk) { ensureSkpdData(sk.id); });
    if (!baru.some(function(sk) { return String(sk.id) === String(idAktifLama); })) {
      db.id.skpd = baru[0].id;
    }

    sv();
    render();
    alert(
      'Impor Master SKPD berhasil.\n' +
      'Diperbarui: ' + jumlahDiperbarui + '\n' +
      'Ditambahkan: ' + jumlahDitambahkan + '\n' +
      'SKPD lama yang dipertahankan: ' + jumlahDipertahankan + '.'
    );
  });

  ev.target.value = '';
};


function escapeHtmlApp(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function adminCall(name,args,success){if(!window.EREKON_ADMIN_CALL){alert('Sesi administrator belum siap.');return;}window.EREKON_ADMIN_CALL(name,args,success,function(e){alert(e&&e.message?e.message:'Permintaan gagal.');});}
function vManajemenPengguna(){if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin')return '<div class="card">Akses ditolak.</div>';return '<div class="card"><div class="ch"><h2>Daftar Nama Operator yang Diizinkan</h2></div><div class="g2"><div class="fg"><label>Nama lengkap sesuai data resmi</label><input id="eligibleOperatorName" maxlength="100" placeholder="Masukkan nama lengkap Operator"></div><div class="fg" style="display:flex;align-items:end;gap:8px;flex-wrap:wrap"><button class="btn btn-p" onclick="tambahNamaOperatorDiizinkan()">Tambahkan Nama</button><button class="btn" onclick="unduhTemplateNamaOperator()">Unduh Template</button><label class="btn btn-ok" style="cursor:pointer">Impor Nama dari Excel<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="imporNamaOperatorExcel(event)"></label></div></div><p style="font-size:11px;color:#64748b">Impor Excel (.xlsx/.xls) atau CSV. Letakkan nama lengkap pada kolom pertama, satu nama per baris. Nama yang sudah terdaftar akan dilewati.</p><div id="daftarNamaOperatorDiizinkan">Memuat daftar nama...</div></div><div class="card"><div class="ch"><h2>Penanggung Jawab SKPD</h2><button class="btn" onclick="muatPenanggungJawabSKPD()">Muat Ulang</button></div><p style="font-size:12px;color:#64748b">Setiap SKPD memiliki satu penanggung jawab utama. Operator lain tetap dapat membantu pekerjaan. Penugasan dapat disimpan meskipun akun Operator belum dibuat atau diaktifkan.</p><div class="fg"><label>Cari SKPD atau nama penanggung jawab</label><input id="filterPenanggungJawab" placeholder="Ketik nama SKPD atau Operator..." oninput="filterPenanggungJawabSKPD()"></div><div id="daftarPenanggungJawabSKPD">Memuat penugasan...</div></div><div class="card"><div class="ch"><h2>Persetujuan Akun Operator</h2><button class="btn" onclick="muatPermohonanOperator()">Muat Ulang</button></div><div id="permohonanOperator">Memuat permohonan...</div></div><div class="card"><div class="ch"><h2>Daftar Pengguna</h2><button class="btn" onclick="muatDaftarPengguna()">Muat Ulang</button></div><div id="daftarPengguna">Memuat...</div></div><div class="card"><div class="ch"><h2>Audit Aktivitas Terbaru</h2><button class="btn" onclick="muatAuditPengguna()">Muat Audit</button></div><div id="auditPengguna">Klik Muat Audit.</div></div>';}
window._penanggungJawabSKPDData=null;
window.muatPenanggungJawabSKPD=function(){
  var el=document.getElementById('daftarPenanggungJawabSKPD');if(!el)return;
  el.innerHTML='<p style="color:#64748b;font-size:12px">Memuat penugasan...</p>';
  adminCall('apiAdminListSkpdResponsibilities',[],function(data){
    window._penanggungJawabSKPDData=data||{assignments:[],operators:[]};
    window.renderPenanggungJawabSKPD();
  });
};
window.renderPenanggungJawabSKPD=function(){
  var el=document.getElementById('daftarPenanggungJawabSKPD'),data=window._penanggungJawabSKPDData;
  if(!el||!data)return;
  var rows=data.assignments||[],operators=data.operators||[];
  if(!rows.length){el.innerHTML='<p style="color:#64748b;font-size:12px">Belum ada penugasan SKPD.</p>';return;}
  el.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>SKPD</th><th>Penanggung Jawab</th><th>Status Akun</th></tr></thead><tbody>'+rows.map(function(row){
    var options='<option value="'+escapeHtmlApp(row.eligibleNameId)+'" selected>'+escapeHtmlApp(row.operatorName)+'</option>'+operators.filter(function(op){return op.id!==row.eligibleNameId;}).map(function(op){return '<option value="'+escapeHtmlApp(op.id)+'">'+escapeHtmlApp(op.name)+'</option>';}).join('')+'<option value="__clear__">— Kosongkan Penugasan —</option>';
    return '<tr data-responsibility-row data-search="'+escapeHtmlApp((row.skpdName+' '+row.operatorName).toLowerCase())+'"><td>'+escapeHtmlApp(row.skpdName)+'</td><td><select aria-label="Penanggung jawab '+escapeHtmlApp(row.skpdName)+'" data-skpd-id="'+escapeHtmlApp(row.skpdId)+'" data-old-value="'+escapeHtmlApp(row.eligibleNameId)+'" onchange="ubahPenanggungJawabSKPD(this)">'+options+'</select></td><td>'+(row.accountCreated?'Akun sudah terdaftar':'Akun belum dibuat / belum terdaftar')+'</td></tr>';
  }).join('')+'</tbody></table></div><p style="font-size:11px;color:#64748b;margin-top:8px">Jumlah SKPD dengan penugasan: '+rows.length+'. SKPD yang memang tidak menjalani rekonsiliasi tidak ditampilkan.</p>';
  window.filterPenanggungJawabSKPD();
};
window.filterPenanggungJawabSKPD=function(){
  var input=document.getElementById('filterPenanggungJawab'),q=input?input.value.trim().toLowerCase():'';
  document.querySelectorAll('[data-responsibility-row]').forEach(function(row){row.hidden=!!q&&row.getAttribute('data-search').indexOf(q)<0;});
};
window.ubahPenanggungJawabSKPD=function(select){
  if(!select)return;
  var skpdId=select.getAttribute('data-skpd-id'),nextId=select.value;
  var row=(window._penanggungJawabSKPDData&&window._penanggungJawabSKPDData.assignments||[]).find(function(x){return x.skpdId===skpdId;});
  if(!row||row.eligibleNameId===nextId)return;
  var oldId=row.eligibleNameId,oldName=row.operatorName;
  var clearing=nextId==='__clear__';
  var next=(window._penanggungJawabSKPDData.operators||[]).find(function(x){return x.id===nextId;});
  var question=clearing
    ?'Kosongkan penanggung jawab SKPD '+row.skpdName+' yang saat ini ditangani '+oldName+'? Penugasan formal akan dilepas, tetapi akun operator, data, dan riwayat rekonsiliasi tetap aman.'
    :'Alihkan tanggung jawab '+row.skpdName+' dari '+oldName+' kepada '+(next?next.name:'Operator baru')+'? Admin dan kedua penanggung jawab akan menerima notifikasi.';
  if(!confirm(question)){select.value=oldId;return;}
  select.disabled=true;
  adminCall(clearing?'apiAdminClearSkpdResponsibility':'apiAdminSetSkpdResponsibility',[skpdId,nextId],function(){
    alert(clearing?'Penugasan SKPD berhasil dikosongkan.':'Penanggung jawab SKPD berhasil diperbarui. Notifikasi telah dikirim ke Admin dan penanggung jawab terkait.');
    muatPenanggungJawabSKPD();
  });
  setTimeout(function(){if(select.isConnected)select.disabled=false;},5000);
};
window.unduhTemplateNamaOperator=function(){
  downloadWorkbook('Template_Nama_Operator.xlsx',['Nama Lengkap'],[],'Nama Operator');
};
window.imporNamaOperatorExcel=function(event){
  var file=event.target.files&&event.target.files[0];if(!file)return;
  var input=event.target;input.value='';
  if(typeof XLSX==='undefined'){alert('Komponen pembaca Excel belum termuat.');return;}
  var reader=new FileReader();
  reader.onload=function(e){
    try{
      var workbook=XLSX.read(new Uint8Array(e.target.result),{type:'array'});
      var sheet=workbook.Sheets[workbook.SheetNames[0]];
      var rows=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
      if(!rows.length){alert('File tidak berisi data.');return;}
      var first=String((rows[0]||[])[0]||'').trim().toLowerCase();
      var start=['nama','nama lengkap','nama operator','nama lengkap operator'].includes(first)?1:0;
      var names=rows.slice(start).map(function(row){return String((row||[])[0]||'').trim().replace(/\s+/g,' ');}).filter(Boolean);
      if(!names.length){alert('Kolom pertama belum berisi nama Operator.');return;}
      if(names.length>500){alert('Maksimal 500 nama dalam satu kali impor.');return;}
      if(!confirm('Ditemukan '+names.length+' nama. Lanjutkan impor?'))return;
      adminCall('apiAdminBulkAddEligibleOperatorNames',[names],function(result){
        var imported=Number(result&&result.imported)||0,skipped=Number(result&&result.skipped)||0;
        alert('Impor selesai.\nNama baru ditambahkan: '+imported+'\nNama dilewati (sudah ada/duplikat): '+skipped);
        muatNamaOperatorDiizinkan();
      });
    }catch(err){alert('File gagal dibaca: '+(err&&err.message||'format tidak sesuai'));}
  };
  reader.onerror=function(){alert('File gagal dibaca.');};
  reader.readAsArrayBuffer(file);
};
window.muatNamaOperatorDiizinkan=function(){
  if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin')return;
  adminCall('apiAdminListEligibleOperatorNames',[],function(items){
    var el=document.getElementById('daftarNamaOperatorDiizinkan');if(!el)return;
    if(!items||!items.length){el.innerHTML='<p style="color:#64748b;font-size:12px">Belum ada nama Operator yang diizinkan.</p>';return;}
    el.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Nama Lengkap</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>'+(items||[]).map(function(item){
      var id=/^[0-9a-f-]{36}$/i.test(String(item.id||''))?String(item.id):'';
      var status=item.alreadyRegistered?(item.active?'Sudah memiliki akun':'Akun dinonaktifkan'): (item.active?'Siap mendaftar':'Dinonaktifkan');
      var action=!item.alreadyRegistered&&id?'<button class="btn" onclick="ubahStatusNamaOperator(&quot;'+id+'&quot;,'+(!item.active)+')">'+(item.active?'Nonaktifkan':'Aktifkan')+'</button> <button class="btn btn-er" onclick="hapusNamaOperatorDiizinkan(&quot;'+id+'&quot;)">Hapus</button>':'—';
      return '<tr><td>'+escapeHtmlApp(item.fullName)+'</td><td>'+status+'</td><td>'+action+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  });
};
window.tambahNamaOperatorDiizinkan=function(){
  var input=document.getElementById('eligibleOperatorName');if(!input||!input.value.trim()){alert('Masukkan nama lengkap Operator.');return;}
  var name=input.value.trim();
  adminCall('apiAdminAddEligibleOperatorName',[name],function(){input.value='';muatNamaOperatorDiizinkan();});
};
window.ubahStatusNamaOperator=function(id,active){
  if(!confirm(active?'Aktifkan kembali nama ini untuk pendaftaran?':'Nonaktifkan nama ini dari pendaftaran?'))return;
  adminCall('apiAdminSetEligibleOperatorNameActive',[id,active],function(){muatNamaOperatorDiizinkan();});
};
window.hapusNamaOperatorDiizinkan=function(id){
  if(!confirm('Hapus nama ini dari daftar nama Operator yang diizinkan? Tindakan ini tidak dapat dibatalkan.'))return;
  adminCall('apiAdminDeleteEligibleOperatorName',[id],function(){muatNamaOperatorDiizinkan();});
};
window.muatPermohonanOperator=function(){
  if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin')return;
  adminCall('apiAdminListOperatorRegistrationRequests',['pending'],function(rows){
    var el=document.getElementById('permohonanOperator');if(!el)return;
    if(!rows||!rows.length){el.innerHTML='<p style="color:#64748b;font-size:12px">Belum ada permohonan yang menunggu persetujuan.</p>';return;}
    el.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Nama Lengkap</th><th>Username</th><th>Tanggal Pengajuan</th><th>Tindakan</th></tr></thead><tbody>'+(rows||[]).map(function(row){
      var id=/^[0-9a-f-]{36}$/i.test(String(row.id||''))?String(row.id):'';
      var date=row.createdAt?new Date(row.createdAt).toLocaleString('id-ID'):'—';
      var actions=id?'<button class="btn btn-p" onclick="tinjauPermohonanOperator(&quot;'+id+'&quot;,&quot;approve&quot;)">Setujui</button> <button class="btn btn-er" onclick="tinjauPermohonanOperator(&quot;'+id+'&quot;,&quot;reject&quot;)">Tolak</button>':'—';
      return '<tr><td>'+escapeHtmlApp(row.fullName)+'</td><td>'+escapeHtmlApp(row.username)+'</td><td>'+escapeHtmlApp(date)+'</td><td>'+actions+'</td></tr>';
    }).join('')+'</tbody></table></div>';
  });
};
window.tinjauPermohonanOperator=function(id,decision){
  if(decision==='approve'){
    if(!confirm('Setujui permohonan ini? Akun Operator akan langsung aktif dan dapat mengakses seluruh SKPD.'))return;
    adminCall('apiAdminReviewOperatorRegistration',[id,'approve',''],function(result){
      alert('Permohonan disetujui. Akun '+(result&&result.user&&result.user.username||'Operator')+' sudah aktif.');
      muatPermohonanOperator();muatNamaOperatorDiizinkan();muatDaftarPengguna();
    });
    return;
  }
  var reason=prompt('Alasan penolakan (opsional):');if(reason===null)return;
  if(!confirm('Tolak permohonan akun Operator ini?'))return;
  adminCall('apiAdminReviewOperatorRegistration',[id,'reject',reason],function(){
    alert('Permohonan ditolak.');muatPermohonanOperator();
  });
};
window.muatDaftarPengguna=function(){if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin')return;adminCall('apiAdminListUsers',[],function(users){var el=document.getElementById('daftarPengguna');if(!el)return;el.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Nama</th><th>Username</th><th>Status</th><th>Login Terakhir</th><th>Tindakan</th></tr></thead><tbody>'+(users||[]).map(function(u){var dt=u.lastLoginAt?new Date(u.lastLoginAt).toLocaleString('id-ID'):'Belum pernah';var safeId=/^[0-9a-f-]{36}$/i.test(String(u.id||''))?String(u.id):'';var a=u.role==='operator'&&safeId?'<button class="btn" onclick="resetPasswordOperator(&quot;'+safeId+'&quot;)">Reset Password</button> <button class="btn" onclick="ubahStatusOperator(&quot;'+safeId+'&quot;,'+(!u.active)+')">'+(u.active?'Nonaktifkan':'Aktifkan')+'</button> <button class="btn btn-er" onclick="hapusAkunOperator(&quot;'+safeId+'&quot;)">Hapus Akun</button>':'Administrator';return '<tr><td>'+escapeHtmlApp(u.name)+'</td><td>'+escapeHtmlApp(u.username)+'</td><td>'+(u.active?'Aktif':'Nonaktif')+'</td><td>'+escapeHtmlApp(dt)+'</td><td>'+a+'</td></tr>';}).join('')+'</tbody></table></div>';});};
window.buatAkunOperator=function(){var n=document.getElementById('userNewName'),u=document.getElementById('userNewUsername'),p=document.getElementById('userNewPassword');if(!n||!u||!p||!n.value.trim()||!u.value.trim()||p.value.length<12){alert('Lengkapi nama, username, dan password sementara minimal 12 karakter.');return;}adminCall('apiAdminCreateOperator',[n.value,u.value,p.value],function(){alert('Akun operator berhasil dibuat.');n.value='';u.value='';p.value='';muatDaftarPengguna();});};
window.resetPasswordOperator=function(id){var p=prompt('Password sementara baru (minimal 12 karakter):');if(p===null)return;if(p.length<12){alert('Password minimal 12 karakter.');return;}adminCall('apiAdminResetOperatorPassword',[id,p],function(){alert('Password direset. Operator wajib menggantinya saat login.');muatDaftarPengguna();});};
window.ubahStatusOperator=function(id,active){if(!confirm(active?'Aktifkan kembali akun Operator? Nama pendaftaran tetap nonaktif sampai Admin mengaturnya secara terpisah.':'Nonaktifkan akun Operator ini? Akses login langsung dicabut, nama pada daftar pendaftaran ikut dinonaktifkan, dan riwayat aktivitas tetap disimpan.'))return;adminCall('apiAdminSetOperatorActive',[id,active],function(){muatDaftarPengguna();muatNamaOperatorDiizinkan();});};
window.hapusAkunOperator=function(id){if(!confirm('Hapus akun operator ini secara permanen? Akun tidak dapat digunakan lagi dan sesi login akan dicabut. Tindakan ini tidak dapat dibatalkan.'))return;adminCall('apiAdminDeleteOperator',[id],function(){alert('Akun operator berhasil dihapus.');muatDaftarPengguna();});};
window.muatAuditPengguna=function(){adminCall('apiGetAuditLog',[100],function(rows){var el=document.getElementById('auditPengguna');if(!el)return;el.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Modul</th><th>Detail</th></tr></thead><tbody>'+(rows||[]).map(function(x){return '<tr><td>'+escapeHtmlApp(new Date(x.at).toLocaleString('id-ID'))+'</td><td>'+escapeHtmlApp(x.name||'Sistem')+'</td><td>'+escapeHtmlApp(x.action)+'</td><td>'+escapeHtmlApp(x.module)+'</td><td>'+escapeHtmlApp(x.detail)+'</td></tr>';}).join('')+'</tbody></table></div>';});};

function vPejabat() {
  var p=db.pj;
  return '<div class="card"><div class="ch"><h2>Master Pejabat BKAD Kota Sungai Penuh</h2></div>' +
    '<section class="pejabat-section"><h3>Identitas Instansi</h3><div class="g2">' +
      '<div class="fg"><label>Instansi</label><input value="'+escapeHtmlApp(p.inst)+'" onchange="db.pj.inst=this.value;sv();"></div>' +
      '<div class="fg"><label>Alamat Kop Surat</label><input value="'+escapeHtmlApp(p.alm)+'" onchange="db.pj.alm=this.value;sv();"></div>' +
    '</div></section>' +
    '<section class="pejabat-section"><h3>Pengurus Barang Pengelola — Pihak II</h3><p class="hint">Jabatan formal: Kepala Bidang Pengelolaan Barang Milik Daerah.</p><div class="g2">' +
      '<div class="fg"><label>Nama Pengurus Barang Pengelola</label><input value="'+escapeHtmlApp(p.kbNama)+'" onchange="db.pj.kbNama=this.value;sv();"></div>' +
      '<div class="fg"><label>NIP Pengurus Barang Pengelola</label><input value="'+escapeHtmlApp(p.kbNip)+'" onchange="db.pj.kbNip=this.value;sv();"></div>' +
      '<div class="fg"><label>Pangkat/Golongan Pengurus Barang Pengelola</label><input value="'+escapeHtmlApp(p.kbGol||'')+'" onchange="db.pj.kbGol=this.value;sv();" placeholder="Contoh: Penata Tk. I / III/d"></div>' +
    '</div></section>' +
    '<section class="pejabat-section"><h3>Pejabat Penatausahaan Barang — Kepala BKAD</h3><div class="g2">' +
      '<div class="fg"><label>Nama Kepala BKAD</label><input value="'+escapeHtmlApp(p.kaNama)+'" onchange="db.pj.kaNama=this.value;sv();"></div>' +
      '<div class="fg"><label>Pangkat/Golongan Kepala BKAD</label><input value="'+escapeHtmlApp(p.kaGol||'')+'" onchange="db.pj.kaGol=this.value;sv();" placeholder="Contoh: Pembina / IV/a"></div>' +
      '<div class="fg"><label>NIP Kepala BKAD</label><input value="'+escapeHtmlApp(p.kaNip)+'" onchange="db.pj.kaNip=this.value;sv();"></div>' +
    '</div></section></div>';
}
function vCetak() {
  var group = groupBARForSkpd(db.id.skpd);
  var mode = window.barMode || (group ? 'gabungan' : 'tunggal');
  return '<div class="card"><div class="ch"><h2>Cetak Paket Lengkap BAR Format V.2 (Kertas A4)</h2></div><p>Klik tombol di bawah untuk mencetak Halaman Utama BA V.2 dan tepat 9 lampiran: Saldo Awal, Saldo Akhir, serta 7 lampiran rincian aset.</p>' +
    (group ? '<div class="fg"><label>Mode Nilai BAR — '+escapeHtmlApp(group.name)+'</label><select id="barModeSelect" onchange="window.barMode=this.value"><option value="gabungan" '+(mode==='gabungan'?'selected':'')+'>Nilai Gabungan — seluruh anggota kelompok</option><option value="tunggal" '+(mode==='tunggal'?'selected':'')+'>Nilai SKPD Tunggal — SKPD aktif</option></select></div>' : '') +
    '<button class="btn btn-p" onclick="cetakSemua(\'preview\')">Preview Paket BAR</button> <button class="btn" onclick="cetakSemua()">Cetak Sekarang / Simpan PDF</button></div>';
}
function groupBARForSkpd(skpdId) {
  var groups = [
    { id:'bagian_umum', name:'Bagian Umum', members:['s1797258102940-jlyas','s1797258102940-3tsz8','s1797258102940-z8q7b'], representative:'s1797258102940-3tsz8' },
    { id:'dinas_pendidikan', name:'Dinas Pendidikan', members:['s1797258102940-k3cij','s1797258102940-79trd','s1797258102940-os3t9','s1797258102940-p5ba6','s1797258102940-9pkgj','s1797258102940-tccf9','s1797258102940-d7672','s1797258102940-e4rr4','s1797258102940-gzpgk','s1797258102940-sg5pa','s1797258102940-dnh0j','s1797258102940-c3646','s1797258102940-non2j','s1797258102940-q395s'], representative:'s1797258102940-k3cij' },
    { id:'bkad_pbmd', name:'Badan Keuangan dan Aset Daerah', members:['s1797258102940-87lhr','s1797258102940-ogq8k'], representative:'s1797258102940-87lhr' }
  ];
  return groups.find(function(g){return g.members.some(function(id){return String(id)===String(skpdId);});}) || null;
}
function gabungNilaiBAR(values) {
  if (values.every(function(v){return v!==null && v!=='' && isFinite(Number(v));})) return values.reduce(function(a,b){return a+Number(b);},0);
  if (values.every(Array.isArray)) return values.reduce(function(a,b){return a.concat(b);},[]);
  if (values.every(function(v){return v && typeof v==='object' && !Array.isArray(v);})) {
    var out={}; values.forEach(function(v){Object.keys(v).forEach(function(k){(out[k]||(out[k]=[])).push(v[k]);});});
    Object.keys(out).forEach(function(k){out[k]=gabungNilaiBAR(out[k]);}); return out;
  }
  return values[0];
}
function siapkanScopeBARKelompok(group) {
  var previous={id:db.id.skpd,skpd:db.skpd,simda:db.simda};
  var representative=(db.skpd||[]).find(function(s){return String(s.id)===String(group.representative);});
  if(!representative) throw new Error('SKPD perwakilan kelompok tidak ditemukan pada Master SKPD.');
  var records=group.members.map(function(id){
    var skpd=(db.skpd||[]).find(function(s){return String(s.id)===String(id);});
    var data=db.dataSkpd&&db.dataSkpd[id];
    if(!skpd||!data) throw new Error('Data anggota '+(skpd?skpd.nama:id)+' belum tersedia pada perangkat BAR. Pastikan seluruh data anggota termuat.');
    return data;
  });
  var aggregate={};
  ['awal','peng','ket','mut','cat'].forEach(function(key){
    var vals=records.map(function(r){return r[key]||{};});
    aggregate[key]=gabungNilaiBAR(vals);
  });
  var syntheticId='__erekon_bar_group__'+group.id;
  var synthetic=Object.assign({},representative,{id:syntheticId,kode:'__BAR_GROUP_'+group.id+'__',nama:group.name});
  var simdaRows=(previous.simda&&Array.isArray(previous.simda.rows)?previous.simda.rows:[]);
  var sourceRows=group.members.map(function(id){var s=(previous.skpd||[]).find(function(x){return String(x.id)===String(id);});return s&&simdaRows.find(function(r){return String(r.kode||'').trim()===String(s.kode||'').trim()&&!r.masterOnly;});});
  var missingRows=sourceRows.filter(function(row){return !row;});
  if(missingRows.length) throw new Error('Data SIMDA belum tersedia untuk '+missingRows.length+' anggota kelompok. Nilai gabungan tidak dapat dihitung secara lengkap.');
  var mappings=['tanah','peralatan_mesin','gedung_bangunan','jalan_irigasi_jaringan','aset_tetap_lainnya','konstruksi_dalam_pengerjaan','aset_rb','aset_tb','akum_amortisasi_atb','akum_penyusutan_aset_lainnya','sewa','pinjam_pakai','pdam'];
  var sumRow={kode:synthetic.kode};
  mappings.forEach(function(k){sumRow[k]=sourceRows.reduce(function(total,row){return total+Number(row&&row[k]||0);},0);});
  db.skpd=previous.skpd.concat([synthetic]);
  db.dataSkpd[syntheticId]=aggregate;
  db.simda=Object.assign({},previous.simda||{},{rows:simdaRows.concat([sumRow])});
  db.id.skpd=syntheticId;
  return function(){db.id.skpd=previous.id;db.skpd=previous.skpd;db.simda=previous.simda;delete db.dataSkpd[syntheticId];};
}
function hariIndo(s) {
  if (!s) return "-";
  var d = new Date(s + "T00:00:00");
  return ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"][d.getDay()];
}

function rp2(n, digits) {
  var v = Number(n || 0);
  if (v === 0) return "-";
  return rpMutasi(v, digits);
}

function mapBarisMutasi(jns) {
  var j = (jns || "").toLowerCase();
  if (j.indexOf("jkn") >= 0 || j.indexOf("bos") >= 0 || j.indexOf("blud") >= 0) return "1j";
  if (j.indexOf("pengadaan") >= 0 || j.indexOf("belanja modal") >= 0) return "1a_lra";
  if (j.indexOf("hibah") >= 0) return "1b";
  if (j.indexOf("kontrak") >= 0 || j.indexOf("perjanjian") >= 0) return "1c";
  if (j.indexOf("penghapusan") >= 0 && j.indexOf("putusan") >= 0) return "7c";
  if (j.indexOf("putusan") >= 0) return "1e";
  // Prioritaskan pemindahtanganan sebelum kata umum "penghapusan";
  // opsi gabungan "Penghapusan / Pemindahtanganan" masuk kategori 7a.
  if (j.indexOf("pemindahtanganan") >= 0) return "7a";
  if (j.indexOf("divestasi") >= 0) return "1f";
  if (j.indexOf("inventari") >= 0) return "1g";
  if (j.indexOf("tukar") >= 0) return "1h";
  if (j.indexOf("pembatalan") >= 0) return "1i";
  if (j.indexOf("status penggunaan") >= 0) return "7b";
  if (j.indexOf("transfer") >= 0 || j.indexOf("pengalihan") >= 0 || j.indexOf("penyerahan") >= 0) return "2a";
  if (j.indexOf("penerimaan internal") >= 0) return "3";
  if (j.indexOf("pengeluaran internal") >= 0 || j.indexOf("pemakaian") >= 0 || j.indexOf("penyaluran") >= 0) return "4";
  if (j.indexOf("reklasifikasi") >= 0 || j.indexOf("pengembalian dari") >= 0 || j.indexOf("pemulihan dari rusak berat") >= 0) return "5";
  if (j.indexOf("koreksi") >= 0 || j.indexOf("kapitalisasi") >= 0) return "6";
  if (j.indexOf("peraturan") >= 0) return "7d";
  if (j.indexOf("pemusnahan") >= 0) return "7e";
  if (j.indexOf("penghapusan") >= 0 || j.indexOf("rusak") >= 0) return "7f";
  return "6";
}

function getJabatanKepalaSkpd(namaSkpd) {
  var nama = String(namaSkpd || '').trim();
  if (!nama) return '-';

  // Nomenklatur khusus didahulukan sebelum pola umum "Kepala + Nama SKPD".
  var aturan = [
    { pola: /\bSekretariat\b/i, jabatan: 'Sekretaris' },
    { pola: /\bKelurahan\b/i, jabatan: 'Lurah' },
    { pola: /\bKecamatan\b/i, jabatan: 'Camat' },
    { pola: /\bInspektorat\b/i, jabatan: 'Inspektur' }
  ];

  for (var i = 0; i < aturan.length; i++) {
    if (aturan[i].pola.test(nama)) {
      return nama.replace(aturan[i].pola, aturan[i].jabatan);
    }
  }
  return 'Kepala ' + nama;
}

function buildHalamanBA(s, p, ttd) {
  var d = db.id.tgl ? new Date(db.id.tgl + "T00:00:00") : null;
  var b = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  var td = d ? { hari: hariIndo(db.id.tgl), tgl: d.getDate(), bln: b[d.getMonth()], thn: d.getFullYear() } : { hari:"-", tgl:"-", bln:"-", thn:"-" };

  // Tentukan tanggal posisi Neraca otomatis berdasarkan Periode (Semester I vs Semester II/Tahunan)
  var perStr = (db.id.per || "").toLowerCase();
  var thnNeraca = (db.id.per || "").match(/\b(20\d{2})\b/);
  var tahun = thnNeraca ? thnNeraca[1] : td.thn;
  var isSem1 = (perStr.indexOf("semester i") >= 0 && perStr.indexOf("semester ii") < 0) || perStr.indexOf("semester 1") >= 0;
  var tglNeraca = isSem1 ? ("30 Juni " + tahun) : ("31 Desember " + tahun);

  var logo = LOGO_SPN;
  return '<div class="pg">' +
    '<div class="kop-tbl">' +
      '<div class="kop-logo"><img src="'+logo+'" onerror="this.style.display=\'none\'"></div>' +
      '<div class="kop-txt">' +
        '<div class="kop-t1">PEMERINTAH KOTA SUNGAI PENUH</div>' +
        '<div class="kop-t2">'+escapeHtmlApp(p.inst || 'BADAN KEUANGAN DAN ASET DAERAH')+'</div>' +
        '<div class="kop-t3">'+escapeHtmlApp(p.alm || 'Jalan Gajah Mada Desa Aur Duri Kec. Pondok Tinggi Kota Sungai Penuh Provinsi Jambi 37114')+'</div>' +
        '<div class="kop-t4">Telp/Fax. (0748) 22928</div>' +
      '</div>' +
      '<div class="kop-email">e-mail: dppka@sungaipenuhkota.go.id</div>' +
    '</div>' +
    '<div class="kop-line2"></div>' +
    '<div class="ba-hdr"><div class="ba-main-title">BERITA ACARA REKONSILIASI BARANG MILIK DAERAH (BMD)</div><div class="ba-skpd">'+escapeHtmlApp(s.nama).toUpperCase()+'</div><div class="ba-period">'+escapeHtmlApp(db.id.per).toUpperCase()+'</div><div class="ba-no">NOMOR : '+escapeHtmlApp(db.id.no)+'</div></div>' +
    '<div class="ba-body">' +
    '<p class="ba-p">Pada hari ini <b>'+td.hari+'</b> Tanggal <b>'+td.tgl+'</b> Bulan <b>'+td.bln+'</b> Tahun <b>'+td.thn+'</b> Bertempat di Badan Keuangan dan Aset Daerah, yang bertandatangan di bawah ini :</p>' +
        '<table class="pihak-tbl">' +
      '<tr><td width="24">I.</td><td width="105">Nama</td><td width="12">:</td><td><b>'+escapeHtmlApp(s.ka)+'</b></td></tr>' +
      '<tr><td></td><td>NIP</td><td>:</td><td>'+escapeHtmlApp(s.kaNip)+'</td></tr>' +
      '<tr><td></td><td>Pangkat/Gol</td><td>:</td><td>'+escapeHtmlApp(s.kaGol||'-')+'</td></tr>' +
      '<tr><td></td><td>Jabatan</td><td>:</td><td>'+escapeHtmlApp(s.jabatanBAR || getJabatanKepalaSkpd(s.nama))+'</td></tr>' +
      '<tr><td></td><td colspan="3" style="padding-top:6px;">Dalam hal ini bertindak sebagai Pengguna Barang, selanjutnya sebagai PIHAK PERTAMA.</td></tr>' +
      '<tr><td colspan="4" style="height:10px;"></td></tr>' +
      '<tr><td>II.</td><td>Nama</td><td>:</td><td><b>'+escapeHtmlApp(p.kbNama)+'</b></td></tr>' +
      '<tr><td></td><td>NIP</td><td>:</td><td>'+escapeHtmlApp(p.kbNip)+'</td></tr>' +
      '<tr><td></td><td>Pangkat/Gol</td><td>:</td><td>'+escapeHtmlApp(p.kbGol||'-')+'</td></tr>' +
      '<tr><td></td><td>Jabatan</td><td>:</td><td>'+escapeHtmlApp(p.kbJabatan || 'Kepala Bidang Pengelolaan Barang Milik Daerah')+'</td></tr>' +
      '<tr><td></td><td colspan="3" style="padding-top:6px;">Dalam hal ini bertindak sebagai Pengurus Barang Pengelola, selanjutnya sebagai PIHAK KEDUA.</td></tr>' +
    '</table>' +
    '<p class="ba-p">PIHAK PERTAMA dan PIHAK KEDUA telah melaksanakan rekonsiliasi data BMD dengan membandingkan data laporan BMD dengan laporan Neraca per <b>'+tglNeraca+'</b> Dengan hasil sebagaimana dalam Lampiran</p>' +
    '<p class="ba-p" style="text-indent:28px;">Demikian Berita Acara Rekonsiliasi dibuat dengan sebenar-benarnya, untuk dapat dipergunakan dalam rangka mendukung Laporan BMD.</p>' + ttd + '</div></div>';
}
function buildLampRekap(noLamp, judul, isAkhir, ttd) {
  var rowsDef = [
    { grp:'A.', lbl:'ASET LANCAR' }, { no:'1.', lbl:'Persediaan', k:'persediaan' },
    { grp:'B.', lbl:'ASET TETAP' }, { no:'1.', lbl:'Tanah', k:'kib_a' }, { no:'2.', lbl:'Peralatan mesin', k:'kib_b' },
    { no:'3.', lbl:'Gedung dan Bangunan', k:'kib_c' }, { no:'4.', lbl:'Jalan, Irigasi dan Jaringan', k:'kib_d' },
    { no:'5.', lbl:'Aset Tetap Lainnya', k:'kib_e' }, { no:'6.', lbl:'Konstruksi Dalam Pengerjaan', k:'kib_f' },
    { no:'7.', lbl:'Akumulasi Penyusutan', k:null },
    { grp:'C.', lbl:'ASET LAINNYA' },
    { no:'1.', lbl:'Aset Kondisi Rusak Berat', k:'aset_rb' },
    { no:'2.', lbl:'Aset Tidak Berwujud', k:'aset_tb' },
    { no:'3.', lbl:'Aset Dimanfaatkan Pihak Lain', k:'aset_mp' },
    { no:'4.', lbl:'Akumulasi Amortisasi Aset Tidak Berwujud', k:'akum_amortisasi_atb' },
    { no:'5.', lbl:'Akumulasi Penyusutan Aset Lainnya', k:'akum_penyusutan_aset_lainnya' }
  ];
  var tbody = rowsDef.map(function(row) {
    if (row.grp) return '<tr><td class="ctr bld">'+row.grp+'</td><td class="bld">'+row.lbl+'</td><td class="num">'+(row.grp==='A.'?'-':'')+'</td><td></td><td></td><td></td></tr>';
    if (!row.k && !row.keys) return '<tr><td class="ctr">'+row.no+'</td><td>'+row.lbl+'</td><td></td><td></td><td></td><td></td></tr>';
    var keys = row.keys || [row.k];
    var parts = keys.map(function(k) { return rekap(k); });
    var val = round4(parts.reduce(function(total, r) { return total + (isAkhir ? r.ap : r.aw); }, 0));
    var sel = round4(parts.reduce(function(total, r) { return total + r.sel; }, 0));
    var sesuai = isAkhir ? (sel === 0) : true;
    var tanpaCentang = keys.some(function(key) { return key === 'akum_amortisasi_atb' || key === 'akum_penyusutan_aset_lainnya'; });
    return '<tr><td class="ctr">'+row.no+'</td><td>'+row.lbl+'</td><td class="num">'+(val===0?'':rp2(val))+'</td>' +
      '<td class="ctr">'+(!tanpaCentang && sesuai?'√':'')+'</td><td class="ctr">'+(!tanpaCentang && !sesuai?'√':'')+'</td><td style="white-space:nowrap;font-size:8.5pt;">'+(isAkhir&&sel!==0?'Cek SIMDA':'')+'</td></tr>';
  }).join('');
  var meta = !isAkhir ? '<div style="width:100%;display:flex;justify-content:flex-end;"><table class="lamp-meta"><tr><td>Lampiran</td><td></td></tr><tr><td>Nomor *</td><td>: '+escapeHtmlApp(db.id.no)+'</td></tr><tr><td>Tanggal *</td><td>: '+tglIndo(db.id.tgl)+'</td></tr></table></div>' : '';
  return '<div class="pg">'+meta+'<div class="lamp-title">BERITA ACARA REKONSILIASI</div><div class="lamp-sub">'+noLamp+' &nbsp;&nbsp; '+judul+'</div>' +
    '<table class="pgrid rekap-grid"><thead><tr><th width="50">No</th><th>Uraian</th><th width="145">Laporan BMD<br>Pengguna Barang (Rp)</th><th width="50">Sesuai (√)</th><th width="50">Tidak Sesuai<br>(√)</th><th width="70">Ket.</th></tr>' +
    '<tr class="col-num"><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr></thead><tbody>'+tbody+'</tbody></table>'+ttd+'</div>';
}
function labelUraianMutasiPDF(x) {
  var uraian = String(x.ur || '-').trim();
  // Redaksi khusus Penghapusan / Pemindahtanganan.
  if (x.jns === 'Penghapusan / Pemindahtanganan' && Number(x.k || 0) > 0) {
    var alasanMap = {
      'Hibah': 'karena dihibahkan kepada pihak lain',
      'Lelang': 'karena telah dijual melalui lelang',
      'Rusak Berat': 'karena dalam kondisi rusak berat',
      'Pemusnahan': 'karena telah dilakukan pemusnahan',
      'Penyertaan Modal': 'karena menjadi objek penyertaan modal pemerintah daerah',
      'Hilang karena pencurian': 'karena hilang akibat pencurian'
    };
    var alasanText = alasanMap[x.alasanPenghapusan] || 'karena dilakukan penghapusan';
    var jenisDokPenghapusan = String(x.jenisDokumenPenghapusan || '').trim();
    if (jenisDokPenghapusan === 'lainnya') jenisDokPenghapusan = String(x.jenisDokumenPenghapusanLainnya || '').trim();
    var nomorSKPenghapusan = String(x.nomorSKPenghapusan || '').trim() || '[nomor SK]';
    var tanggalSKPenghapusan = x.tanggalSKPenghapusan ? formatTanggalDok(x.tanggalSKPenghapusan) : '[tanggal SK]';
    return 'Penghapusan atas ' + uraian + ' berdasarkan Keputusan Wali Kota Sungai Penuh Nomor ' + nomorSKPenghapusan + ' tanggal ' + tanggalSKPenghapusan + ' ' + alasanText + ' berdasarkan ' + (jenisDokPenghapusan || '[jenis dokumen bukti]') + ' Nomor ' + (String(x.nomorDokumenBukti || x.dok || '').trim() || '[nomor dokumen bukti]') + ' tanggal ' + ((x.tanggalDokumenBukti || x.tgl) ? formatTanggalDok(x.tanggalDokumenBukti || x.tgl) : '[tanggal dokumen bukti]') + '.';
  }
  // Redaksi khusus untuk transaksi Koreksi Kurang.
  if (/^Koreksi Kurang$/i.test(String(x.jns || '').trim()) && Number(x.k || 0) > 0) {
    var namaAsetKoreksi = uraian.replace(/^lebih\s+catat\s+/i, '').trim() || uraian;
    var noKoreksi = String(x.dok || '').trim() || '[nomor]';
    var tglKoreksi = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    return 'Koreksi kurang atas ' + namaAsetKoreksi + ' karena terjadi lebih catat pada periode sebelumnya, sesuai dengan BAST Nomor ' + noKoreksi + ' tanggal ' + tglKoreksi + '.';
  }
  // Uraian hibah untuk seluruh kelompok KIB, termasuk persediaan.
  if (/hibah/i.test(x.jns || '') && Number(x.t || 0) > 0) {
    var pemberi = String(x.pihakPemberi || '').trim();
    var noHibah = String(x.dok || '').trim();
    var tglHibah = x.tgl || '';
    var hibah = 'Mutasi tambah dari hibah berupa ' + uraian;
    if (pemberi) hibah += ' dari ' + pemberi;
    hibah += ' berdasarkan BAST';
    if (noHibah) hibah += ' No : ' + noHibah;
    if (tglHibah) hibah += ' tgl : ' + formatTanggalDok(tglHibah);
    return hibah + '.';
  }
  if (/^Reklasifikasi Kurang ke Aset Ekstrakomptabel$/i.test(String(x.jns || '').trim())) {
    var noEkstra = String(x.dok || '').trim() || '[nomor]';
    var tglEkstra = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    var namaAsetEkstra = String(x.ur || '-').trim();
    return 'Reklasifikasi Kurang ke Aset Ekstrakomptabel atas ' + namaAsetEkstra +
      ' karena nilai perolehannya tidak memenuhi batas minimum kapitalisasi aset tetap berdasarkan dokumen Nomor ' +
      noEkstra + ' tanggal ' + tglEkstra + '.';
  }
  // Redaksi khusus reklasifikasi kurang dari KIB A-F ke Aset Tidak Berwujud.
  if (x.to === 'aset_tb' && x.internalReclass && !x.paired) {
    var noAtb = String(x.dok || '').trim() || '[nomor]';
    var tglAtb = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    var jenisDokAtb = String(x.jenisDokumen || x.jenisDok || 'dokumen').trim();
    return 'Reklasifikasi Kurang ke Aset Tidak Berwujud atas ' + uraian + ' karena perubahan klasifikasi aset berdasarkan ' + jenisDokAtb + ' Nomor ' + noAtb + ' tanggal ' + tglAtb + '.';
  }
  // Redaksi khusus reklasifikasi kurang ke Konstruksi Dalam Pengerjaan.
  if (x.to === 'kib_f' && x.internalReclass && !x.paired) {
    var noKDP = String(x.dok || '').trim() || '[nomor]';
    var tglKDP = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    var jenisDokKDP = String(x.jenisDokumen || x.jenisDok || 'dokumen').trim();
    return 'Reklasifikasi Kurang ke Konstruksi Dalam Pengerjaan atas ' + uraian + ' karena perubahan klasifikasi aset berdasarkan ' + jenisDokKDP + ' Nomor ' + noKDP + ' tanggal ' + tglKDP + '.';
  }
  if (x.internalReclass) {
    var asalKel=String(x.sourceGroup||assetLabel(x.sourceKey)||'Kelompok Aset Asal');
    var tujuanKel=String(x.targetGroup||assetLabel(x.to)||'Kelompok Aset Tujuan');
    // Nama kelompok tujuan KDP dibuat konsisten untuk seluruh KIB penerima A-E.
    if (x.sourceKey === 'kib_f') {
      var namaKelompokKDP = {
        kib_a: 'Tanah',
        kib_b: 'Peralatan dan Mesin',
        kib_c: 'Gedung dan Bangunan',
        kib_d: 'Jalan, Irigasi, dan Jaringan',
        kib_e: 'Aset Tetap Lainnya'
      };
      if (namaKelompokKDP[x.to]) tujuanKel = namaKelompokKDP[x.to];
    }
    var namaAsal=String(x.namaAsal||x.ur||'-').trim();
    var namaTujuan=String(x.namaTujuan||x.ur||'-').trim();
    var noRek=String(x.dok||'').trim(), tglRek=x.tgl||'';
    if (x.sourceKey === 'kib_f' && x.paired) {
      var jenisDokMasukKDP=String(x.jenisDokumen||x.jenisDok||'dokumen').trim();
      return 'Reklasifikasi Tambah dari Konstruksi Dalam Pengerjaan atas '+namaTujuan+
        ' karena telah selesai dibangun dan direklasifikasi menjadi '+tujuanKel+
        ' berdasarkan '+jenisDokMasukKDP+' Nomor '+(noRek||'[nomor]')+
        ' tanggal '+(tglRek?formatTanggalDok(tglRek):'[tanggal]')+'.';
    }
    if (x.sourceKey && x.paired) {
      uraian='Reklasifikasi Tambah dari '+asalKel+' berupa '+namaTujuan+' yang berasal dari '+namaAsal;
      var jenisDokMasuk=String(x.jenisDokumen||x.jenisDok||'dokumen').trim();
      if(noRek||tglRek) uraian+=' berdasarkan '+jenisDokMasuk+(noRek?' Nomor '+noRek:'')+(tglRek?' tanggal '+formatTanggalDok(tglRek):'');
      return uraian+'.';
    }
    var jenisDokRek=String(x.jenisDokumen||x.jenisDok||'dokumen').trim();
    if (x.sourceKey === 'kib_f' && x.to !== 'kib_f') {
      return 'Reklasifikasi Kurang dari Konstruksi Dalam Pengerjaan atas ' + namaAsal +
        ' karena telah selesai dibangun dan direklasifikasi menjadi ' + tujuanKel +
        ' berdasarkan ' + jenisDokRek + ' Nomor ' + (noRek||'[nomor]') +
        ' tanggal ' + (tglRek?formatTanggalDok(tglRek):'[tanggal]') + '.';
    }
    return 'Reklasifikasi Kurang ke '+tujuanKel+' atas perubahan '+namaAsal+' menjadi '+namaTujuan+' berdasarkan '+jenisDokRek+' Nomor '+(noRek||'[nomor]')+' tanggal '+(tglRek?formatTanggalDok(tglRek):'[tanggal]')+'.';
  }
  // Reklasifikasi masuk kembali ke KIB dari Aset Rusak Berat / Aset Dimanfaatkan Pihak Lain.
  if (x.jns === 'Reklasifikasi Masuk dari Aset Lainnya' && Number(x.t || 0) > 0) {
    return x.reklasifikasiText || buildReklasifikasiKembali(x.sourceKey || 'aset_mp', x);
  }
  // Keterangan penerimaan pada lampiran Aset Rusak Berat.
  // Harus diperiksa sebelum x.to==='aset_rb' agar tidak tertangkap aturan reklasifikasi keluar.
  if (x.jns==='Reklasifikasi Masuk dari Aset Tetap' && x.sourceKey && x.targetKey==='aset_rb') {
    return 'Reklasifikasi Tambah ke Aset Rusak Berat atas '+uraian+' dari '+String(x.sourceGroup||assetLabel(x.sourceKey))+' karena dalam kondisi rusak berat.';
  }
  // Keterangan reklasifikasi keluar menuju Aset Rusak Berat.
  if (x.to==='aset_rb') {
    return 'Reklasifikasi Kurang ke Aset Rusak Berat atas '+uraian+' karena dalam kondisi rusak berat.';
  }
  // Keterangan transaksi pengembalian pada lampiran Aset Dimanfaatkan Pihak Lain.
  // Tanpa cabang ini, baris mutasi kurang di lampiran tersebut hanya menampilkan nama aset.
  var kibKeys = ['kib_a','kib_b','kib_c','kib_d','kib_e','kib_f'];
  var isPengembalian = x && x.to && kibKeys.indexOf(x.to)>=0 &&
    (x.asal || /Pengembalian dari (Pinjam Pakai|Sewa|PDAM)/i.test(x.jns || ''));
  if (isPengembalian) {
    var uraianPengembalian = buildReklasifikasiKembali(x.asal === 'rusak' ? 'aset_rb' : 'aset_mp', x);
    // Pada lampiran Aset Lainnya, transaksi yang keluar harus memakai redaksi Kurang
    // dan menyebut KIB tujuan. Baris otomatis di KIB penerima (k=0) tetap memakai
    // redaksi tambah semula tanpa pengulangan nama KIB tujuan.
    if (Number(x.k || 0) > 0) {
      var kodeKIBTujuan = { kib_a: 'KIB A (Tanah)', kib_b: 'KIB B (Peralatan dan Mesin)', kib_c: 'KIB C (Gedung dan Bangunan)', kib_d: 'KIB D (Jalan, Irigasi, dan Jaringan)', kib_e: 'KIB E (Aset Tetap Lainnya)', kib_f: 'KIB F (Konstruksi Dalam Pengerjaan)' };
      var tujuanKIB = kodeKIBTujuan[x.to] || assetLabel(x.to);
      uraianPengembalian = uraianPengembalian
        .replace(/^Reklasifikasi Tambah dari /, 'Reklasifikasi Kurang dari ')
        .replace(' berdasarkan BAST', ' dan direklasifikasi ke ' + tujuanKIB + ' berdasarkan BAST');
    }
    return uraianPengembalian;
  }
  // Keterangan khusus reklasifikasi keluar melalui PDAM.
  if (x.to === 'aset_mp' && /PDAM/i.test(x.jns || '')) {
    var pihakPDAM = String(x.pihakPemanfaat || '').trim() || '[pihak pemanfaat]';
    var noPDAM = String(x.dok || '').trim() || '[nomor]';
    var tglPDAM = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    return 'Reklasifikasi Kurang ke Aset Dimanfaatkan Pihak Lain atas ' + uraian + ' yang dimanfaatkan oleh ' + pihakPDAM + ' melalui BASTO dengan Nomor ' + noPDAM + ' tanggal ' + tglPDAM + '.';
  }
  // Keterangan khusus reklasifikasi keluar melalui Pinjam Pakai.
  if (x.to === 'aset_mp' && /Pinjam Pakai/i.test(x.jns || '')) {
    var pihakPinjam = String(x.pihakPemanfaat || '').trim() || '[pihak peminjam]';
    var noPinjam = String(x.dok || '').trim() || '[nomor]';
    var tglPinjam = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    return 'Reklasifikasi Kurang ke Aset Dimanfaatkan Pihak Lain atas ' + uraian + ' yang dipinjampakaikan kepada ' + pihakPinjam + ' berdasarkan BAST Nomor ' + noPinjam + ' tanggal ' + tglPinjam + '.';
  }
  // Keterangan khusus reklasifikasi keluar melalui Sewa.
  if (x.to === 'aset_mp' && /Sewa/i.test(x.jns || '')) {
    var pihakSewa = String(x.pihakPemanfaat || '').trim() || '[pihak penyewa]';
    var noSewa = String(x.dok || '').trim() || '[nomor]';
    var tglSewa = x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]';
    return 'Reklasifikasi Kurang ke Aset Dimanfaatkan Pihak Lain atas ' + uraian + ' yang disewakan kepada ' + pihakSewa + ' berdasarkan BAST Nomor ' + noSewa + ' tanggal ' + tglSewa + '.';
  }
  // Metadata yang sama ikut tampil pada lampiran Aset Lain-lain.
  if (x.jns === 'Reklasifikasi Masuk dari Aset Tetap' && (x.jenisPemanfaatan || x.pihakPemanfaat)) {
    var jnsPem = String(x.jenisPemanfaatan || 'Pemanfaatan').trim();
    var uraianPemanfaatan = 'Reklasifikasi Tambah ke Aset Dimanfaatkan Pihak Lain atas ' + uraian +
      (/PDAM/i.test(jnsPem)
        ? (x.pihakPemanfaat ? ' yang dimanfaatkan oleh ' + String(x.pihakPemanfaat).trim() : ' yang dimanfaatkan oleh [pihak pemanfaat]')
        : ' melalui ' + jnsPem + (x.pihakPemanfaat ? ' oleh ' + String(x.pihakPemanfaat).trim() : ''));
    var no2 = String(x.dok || '').trim(), tgl2 = x.tgl || '';
    var dokPemanfaatan = /PDAM/i.test(jnsPem) ? 'BASTO' : 'BAST';
    if (no2 || tgl2) uraianPemanfaatan += ' berdasarkan ' + dokPemanfaatan + (no2 ? ' Nomor ' + no2 : '') + (tgl2 ? ' tanggal ' + formatTanggalDok(tgl2) : '');
    return uraianPemanfaatan + '.';
  }
  // Uraian mutasi antar-SKPD sesuai format yang ditetapkan.
  if (x.transferRole === 'IN' || x.transferRole === 'OUT' || (x.paired && x.fromSkpdId)) {
    var transferMasuk = x.transferRole === 'IN' || (x.paired && x.fromSkpdId);
    var idSkpd = transferMasuk ? x.fromSkpdId : x.toSkpdId;
    var skpd = (db.skpd || []).find(function(s) { return String(s.id) === String(idSkpd); });
    var namaSkpd = skpd ? skpd.nama : (idSkpd ? 'ID SKPD ' + idSkpd : 'SKPD terkait');
    var noTransfer = String(x.dok || '').trim(), tglTransfer = x.tgl || '';
    if (!transferMasuk) {
      return 'Reklasifikasi kurang dari mutasi antar-SKPD berupa ' + uraian + ' ke ' + namaSkpd + ' berdasarkan BAST Nomor ' + (noTransfer || '[nomor]') + ' tanggal ' + (tglTransfer ? formatTanggalDok(tglTransfer) : '[tanggal]') + '.';
    }
    var kalimatTransfer = 'Mutasi tambah berupa ' + uraian + ' dari ' + namaSkpd + ' berdasarkan BAST';
    if (noTransfer) kalimatTransfer += ' No : ' + noTransfer;
    if (tglTransfer) kalimatTransfer += ' tgl : ' + formatTanggalDok(tglTransfer);
    return kalimatTransfer + '.';
  }
  // Keterangan khusus pengeluaran persediaan dan penghapusan aset lainnya.
  if (Number(x.k || 0) > 0 && x.jns === 'Pemakaian / Penyaluran Persediaan') {
    var noPakai = String(x.dok || '').trim();
    var tglPakai = x.tgl ? formatTanggalDok(x.tgl) : '';
    var pakai = 'Mutasi kurang berupa pemakaian / penyaluran persediaan atas ' + uraian;
    if (noPakai || tglPakai) pakai += ' berdasarkan dokumen' + (noPakai ? ' Nomor ' + noPakai : '') + (tglPakai ? ' tanggal ' + tglPakai : '');
    return pakai + '.';
  }
  if (Number(x.k || 0) > 0 && x.jns === 'Penghapusan / Rusak') {
    var noRusak = String(x.dok || '').trim();
    var tglRusak = x.tgl ? formatTanggalDok(x.tgl) : '';
    var rusak = 'Penghapusan persediaan atas ' + uraian + ' karena rusak';
    if (noRusak || tglRusak) rusak += ' berdasarkan dokumen' + (noRusak ? ' Nomor ' + noRusak : '') + (tglRusak ? ' tanggal ' + tglRusak : '');
    return rusak + '.';
  }
  if (Number(x.k || 0) > 0 && x.jns === 'Penghapusan (SK Kepala Daerah)') {
    return 'Penghapusan atas ' + uraian + ' berdasarkan SK Kepala Daerah Nomor ' + (String(x.dok || '').trim() || '[nomor]') + ' tanggal ' + (x.tgl ? formatTanggalDok(x.tgl) : '[tanggal]') + '.';
  }
  // Narasi umum Mutasi Kurang: jangan biarkan catatan hanya menampilkan nama aset.
  if (Number(x.k || 0) > 0) {
    var jenisKurang = String(x.jns || 'Mutasi Kurang').trim();
    var narasiKurang = 'Mutasi kurang berupa ' + jenisKurang + ' atas ' + uraian;
    var jenisDokKurang = String(x.jenisDokumen || x.jenisDok || '').trim();
    var nomorKurang = String(x.dok || '').trim();
    var tanggalKurang = x.tgl ? formatTanggalDok(x.tgl) : '';
    if (jenisDokKurang) narasiKurang += ' berdasarkan ' + jenisDokKurang;
    else if (nomorKurang || tanggalKurang) narasiKurang += ' berdasarkan dokumen';
    if (nomorKurang) narasiKurang += ' Nomor ' + nomorKurang;
    if (tanggalKurang) narasiKurang += ' tanggal ' + tanggalKurang;
    return narasiKurang + '.';
  }
  // Narasi umum Mutasi Tambah: tetap lengkap meskipun hanya satu aset atau dokumennya berbeda.
  if (Number(x.t || 0) > 0) {
    var jenisTambahTunggal = String(x.jns || 'Mutasi Tambah').trim();
    var narasiTambahTunggal = 'Mutasi tambah berupa ' + jenisTambahTunggal + ' atas ' + uraian;
    var jenisDokTambahTunggal = String(x.jenisDokumen || x.jenisDok || '').trim();
    var nomorTambahTunggal = String(x.dok || '').trim();
    var tanggalTambahTunggal = x.tgl ? formatTanggalDok(x.tgl) : '';
    if (jenisDokTambahTunggal) narasiTambahTunggal += ' berdasarkan ' + jenisDokTambahTunggal;
    else if (nomorTambahTunggal || tanggalTambahTunggal) narasiTambahTunggal += ' berdasarkan dokumen';
    if (nomorTambahTunggal) narasiTambahTunggal += ' Nomor ' + nomorTambahTunggal;
    if (tanggalTambahTunggal) narasiTambahTunggal += ' tanggal ' + tanggalTambahTunggal;
    return narasiTambahTunggal + '.';
  }
  return uraian;
}

function buildLampMatriks(la, ttd) {
  var keys = la.keys || [la.k];
  var allRows = [], totT = 0, totK = 0;

  keys.forEach(function(k) {
    var rk = rekap(k);
    totT += rk.t;
    totK += rk.k;
    rk.rows.forEach(function(x) { allRows.push(x); });
  });

  var sum = {}, lT = [], lK = [];
  allRows.forEach(function(x) {
    var c = mapBarisMutasi(x.jns);
    if (!sum[c]) sum[c] = { t:0, k:0, dt:2, dk:2 };
    if (x.desimal === 4) { if (Number(x.t||0)>0) sum[c].dt=4; if (Number(x.k||0)>0) sum[c].dk=4; }
    sum[c].t += Number(x.t||0);
    sum[c].k += Number(x.k||0);
    if (Number(x.t||0) > 0) lT.push({ ur:labelUraianMutasiPDF(x), nil:Number(x.t), desimal:x.desimal||2, data:x });
    if (Number(x.k||0) > 0) lK.push({ ur:labelUraianMutasiPDF(x), nil:Number(x.k), desimal:x.desimal||2, data:x });
  });

  // Kelompokkan seluruh mutasi berdasarkan jenis dan dokumen/metadata pendukung yang sama.
  function kelompokkanMutasi(items) {
    var kelompok = {}, hasil = [];
    items.forEach(function(it) {
      var x = it.data || {};
      var kunci = JSON.stringify([
        x.jns || '', x.dok || '', x.tgl || '',
        x.nomorSKPenghapusan || '', x.tanggalSKPenghapusan || '',
        x.jenisDokumenPenghapusan || '', x.jenisDokumen || x.jenisDok || '', x.nomorDokumenBukti || '',
        x.tanggalDokumenBukti || '', x.alasanPenghapusan || '',
        x.pihakPemberi || '', x.pihakPemanfaat || '', x.jenisPemanfaatan || '',
        x.to || '', x.asal || '', x.sourceKey || '', x.targetKey || '',
        x.sourceGroup || '', x.targetGroup || '',
        x.toSkpdId || '', x.fromSkpdId || '', x.transferRole || '',
        !!x.internalReclass, !!x.paired
      ]);
      if (!kelompok[kunci]) {
        var nama = String(x.namaAset || x.ur || '').trim();
        if (/^Koreksi Kurang$/i.test(String(x.jns || '').trim())) nama=nama.replace(/^lebih\s+catat\s+/i,'').trim();
        var uraian = String(it.ur || '').trim();
        // Narasi kelompok hanya memuat satu pengantar; nama setiap aset ditempatkan pada rincian.
        if (x.internalReclass && !x.paired) {
          var tujuanKelompok=String(x.targetGroup||assetLabel(x.to)||'kelompok aset tujuan');
          var jenisDokKelompok=String(x.jenisDokumen||x.jenisDok||'dokumen').trim();
          var nomorDokKelompok=String(x.dok||'').trim()||'[nomor]';
          var tanggalDokKelompok=x.tgl?formatTanggalDok(x.tgl):'[tanggal]';
          if (x.to==='aset_tb') {
            uraian='Reklasifikasi Kurang ke Aset Tidak Berwujud atas aset-aset berikut karena perubahan klasifikasi aset berdasarkan '+jenisDokKelompok+' Nomor '+nomorDokKelompok+' tanggal '+tanggalDokKelompok;
          } else if (x.to==='kib_f') {
            uraian='Reklasifikasi Kurang ke Konstruksi Dalam Pengerjaan atas aset-aset berikut karena perubahan klasifikasi aset berdasarkan '+jenisDokKelompok+' Nomor '+nomorDokKelompok+' tanggal '+tanggalDokKelompok;
          } else if (x.sourceKey==='kib_f') {
            uraian='Reklasifikasi Kurang dari Konstruksi Dalam Pengerjaan atas aset-aset berikut karena telah selesai dibangun dan direklasifikasi menjadi '+tujuanKelompok+' berdasarkan '+jenisDokKelompok+' Nomor '+nomorDokKelompok+' tanggal '+tanggalDokKelompok;
          } else {
            uraian='Reklasifikasi Kurang ke '+tujuanKelompok+' atas perubahan aset-aset berikut berdasarkan '+jenisDokKelompok+' Nomor '+nomorDokKelompok+' tanggal '+tanggalDokKelompok;
          }
        } else if (x.internalReclass && x.paired) {
          if (x.sourceKey==='kib_f') {
            uraian='Reklasifikasi Tambah dari Konstruksi Dalam Pengerjaan atas aset-aset berikut karena telah selesai dibangun dan direklasifikasi menjadi '+String(x.targetGroup||assetLabel(x.targetKey)||'kelompok aset tujuan')+' berdasarkan '+String(x.jenisDokumen||x.jenisDok||'dokumen')+' Nomor '+(String(x.dok||'').trim()||'[nomor]')+' tanggal '+(x.tgl?formatTanggalDok(x.tgl):'[tanggal]');
          } else {
            uraian='Reklasifikasi Tambah dari '+String(x.sourceGroup||assetLabel(x.sourceKey)||'kelompok aset asal')+' atas aset-aset berikut yang menjadi '+String(x.targetGroup||'kelompok aset tujuan');
            uraian+=' berdasarkan dokumen';
          }
        } else if (x.jns==='Reklasifikasi Masuk dari Aset Tetap' && x.targetKey==='aset_rb') {
          uraian='Reklasifikasi Tambah ke Aset Rusak Berat atas aset-aset berikut dari '+String(x.sourceGroup||assetLabel(x.sourceKey))+' karena dalam kondisi rusak berat';
        } else if (x.jns==='Reklasifikasi Masuk dari Aset Tetap' && x.targetKey==='aset_mp') {
          var jenisPemanfaatanKelompok=String(x.jenisPemanfaatan||'Pemanfaatan').trim();
          uraian='Reklasifikasi Tambah ke Aset Dimanfaatkan Pihak Lain atas aset-aset berikut melalui '+jenisPemanfaatanKelompok+(x.pihakPemanfaat?' oleh '+String(x.pihakPemanfaat).trim():'');
          uraian+=' berdasarkan '+(/PDAM/i.test(jenisPemanfaatanKelompok)?'BASTO':'BAST');
        } else if (x.jns==='Reklasifikasi Masuk dari Aset Lainnya' && Number(x.t||0)>0) {
          uraian=String(it.ur||'').replace(String(x.namaAset||''),'aset-aset berikut');
        } else if (Number(x.t||0)>0) {
          var jenisTambah=String(x.jns||'Mutasi Tambah').trim();
          var noTambah=String(x.dok||'').trim(), tglTambah=x.tgl?formatTanggalDok(x.tgl):'';
          if (/hibah/i.test(jenisTambah)) {
            uraian='Mutasi tambah dari hibah berupa aset-aset berikut';
            if (x.pihakPemberi) uraian+=' dari '+String(x.pihakPemberi).trim();
            uraian+=' berdasarkan BAST';
          } else if (x.transferRole==='IN' || (x.paired && x.fromSkpdId)) {
            var idSumberTambah=x.fromSkpdId;
            var skpdSumberTambah=(db.skpd||[]).find(function(sk){return String(sk.id)===String(idSumberTambah);});
            uraian='Mutasi tambah berupa aset-aset berikut dari '+(skpdSumberTambah?skpdSumberTambah.nama:'SKPD terkait')+' berdasarkan BAST';
          } else {
            uraian='Mutasi tambah berupa '+jenisTambah+' atas aset-aset berikut';
            if (x.jenisDokumen||x.jenisDok) uraian+=' berdasarkan '+String(x.jenisDokumen||x.jenisDok).trim();
            else if (noTambah||tglTambah) uraian+=' berdasarkan dokumen';
          }
          if (noTambah) uraian+=(/BAST$/i.test(uraian)?' Nomor ':' Nomor ')+noTambah;
          if (tglTambah) uraian+=' tanggal '+tglTambah;
        } else if (/^Koreksi Kurang$/i.test(String(x.jns||'').trim())) {
          uraian='Koreksi kurang atas aset-aset berikut karena terjadi lebih catat pada periode sebelumnya, sesuai dengan BAST Nomor '+(String(x.dok||'').trim()||'[nomor]')+' tanggal '+(x.tgl?formatTanggalDok(x.tgl):'[tanggal]');
        } else {
          if (nama) uraian = uraian.split(nama).join('aset-aset berikut');
          if (x.namaAsal) uraian = uraian.split(String(x.namaAsal)).join('aset-aset berikut');
          if (x.namaTujuan) uraian = uraian.split(String(x.namaTujuan)).join('aset-aset berikut');
          if (uraian==='aset-aset berikut') uraian='Mutasi kurang berupa '+String(x.jns||'transaksi')+' atas aset-aset berikut';
        }
        uraian = uraian.replace(/[.。]$/, '').replace(/:$/, '');
        var gabungan = {
          ur: uraian + ':',
          uraianTunggal: labelUraianMutasiPDF(x),
          nil: 0,
          desimal: it.desimal || 2,
          rincian: []
        };
        kelompok[kunci] = gabungan;
        hasil.push(gabungan);
      }
      kelompok[kunci].nil += it.nil;
      kelompok[kunci].desimal = Math.max(kelompok[kunci].desimal || 2, it.desimal || 2);
      var namaRincian = x.internalReclass ? (String(x.namaAsal || x.ur || '-') + ' menjadi ' + String(x.namaTujuan || '-')) : String(x.namaAset || x.ur || '-');
      if (/^Koreksi Kurang$/i.test(String(x.jns || '').trim())) namaRincian = namaRincian.replace(/^lebih\s+catat\s+/i, '').trim();
      kelompok[kunci].rincian.push({ nama:namaRincian, nilai:it.nil, desimal:it.desimal || 2 });
    });
    return hasil;
  }
  lT = kelompokkanMutasi(lT);
  lK = kelompokkanMutasi(lK);

  function barisMutasiKurangHTML(it, nomor) {
    if(it.rincian&&it.rincian.length===1)return '<tr><td align="center" style="padding:2px 0;vertical-align:top;">'+nomor+'</td><td style="padding:2px 6px;vertical-align:top;font-size:10pt;">'+escapeHtmlApp(it.uraianTunggal||it.ur)+'</td><td align="right" style="padding:2px 0;vertical-align:top;white-space:nowrap;">'+rp2(it.rincian[0].nilai,it.rincian[0].desimal)+'</td></tr>';
    var html = '<tr><td align="center" style="padding:2px 0;vertical-align:top;">' + nomor + '</td><td style="padding:2px 6px;vertical-align:top;font-size:10pt;">' + escapeHtmlApp(it.ur) + '</td><td align="right" style="vertical-align:top;"></td></tr>';
    if (it.rincian && it.rincian.length) {
      html += it.rincian.map(function(r, idx) {
        return '<tr><td></td><td style="padding:1px 6px 1px 14px;vertical-align:top;font-size:10pt;">' + (idx + 1) + '. ' + escapeHtmlApp(r.nama) + '</td><td align="right" style="padding:1px 0;vertical-align:top;white-space:nowrap;">' + rp2(r.nilai,r.desimal) + '</td></tr>';
      }).join('');
    } else {
      html = '<tr><td align="center" style="padding:2px 0;vertical-align:top;">' + nomor + '</td><td style="padding:2px 6px;vertical-align:top;font-size:10pt;">' + escapeHtmlApp(it.ur) + '</td><td align="right" style="vertical-align:top;">' + rp2(it.nil,it.desimal) + '</td></tr>';
    }
    return html;
  }

  function cn(c) {
    return (!sum[c] || (sum[c].t===0 && sum[c].k===0))
      ? '<td></td><td></td>'
      : '<td class="num">'+rp2(sum[c].t,sum[c].dt)+'</td><td class="num">'+rp2(sum[c].k,sum[c].dk)+'</td>';
  }

  var mRows =
    '<tr><td class="ctr">1.</td><td colspan="6">Cara Perolehan</td></tr>' +
    '<tr><td rowspan="10"></td><td>a. &nbsp;Pengadaan dari APBD</td><td></td><td></td><td></td><td></td><td></td></tr>' +
    '<tr><td style="padding-left:18px;">'+escapeHtmlApp(la.lra)+'</td>'+cn('1a_lra')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>b. &nbsp;Hibah</td>'+cn('1b')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>c. &nbsp;Pelaksanaan Dan Perjanjian / Kontrak</td>'+cn('1c')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>e. &nbsp;Putusan Pengadilan</td>'+cn('1e')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>f. &nbsp;Divestasi</td>'+cn('1f')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>g. &nbsp;Hasil Inventariasi</td>'+cn('1g')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>h. &nbsp;Hasil Tukar Menukar</td>'+cn('1h')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>i. &nbsp;Pembatalan Penghapusan</td>'+cn('1i')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>j. &nbsp;Perolehan Lainnya JKN/BOS/BLUD</td>'+cn('1j')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">2.</td><td colspan="6">Penggunaan</td></tr>' +
    '<tr><td></td><td>a. &nbsp;Pengalihan atau Penyerahan BMD</td>'+cn('2a')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">3.</td><td>Penerimaan Internal Pengguna Barang</td>'+cn('3')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">4.</td><td>Pengeluaran Internal Pengguna Barang</td>'+cn('4')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">5.</td><td>Reklasifikasi</td>'+cn('5')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">6.</td><td>Koreksi</td>'+cn('6')+'<td></td><td></td><td></td></tr>' +
    '<tr><td class="ctr">7.</td><td colspan="6">Penghapusan</td></tr>' +
    '<tr><td rowspan="6"></td><td>a. &nbsp;Pemindahtangankan BMD</td>'+cn('7a')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>b. &nbsp;Penyerahan atau Pengalihan Status Penggunaan BMD</td>'+cn('7b')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>c. &nbsp;Putusan Pengadilan Yang Berkekuatan Hukum Tetap</td>'+cn('7c')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>d. &nbsp;Ketentuan Peraturan Perundang-Undangan</td>'+cn('7d')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>e. &nbsp;Pemusnahan</td>'+cn('7e')+'<td></td><td></td><td></td></tr>' +
    '<tr><td>f. &nbsp;Sebab lain</td>'+cn('7f')+'<td></td><td></td><td></td></tr>' +
    '<tr class="tot-row"><td colspan="2" class="ctr">TOTAL</td><td class="num">'+rp2(totT,digitMutasi(allRows,'t'))+'</td><td class="num">'+rp2(totK,digitMutasi(allRows,'k'))+'</td><td></td><td></td><td></td></tr>';

    var cgCat = '<colgroup><col style="width:28px;"><col style="width:auto;"><col style="width:125px;"></colgroup>';
  var catGab = escapeHtmlApp(keys.map(function(k) { return db.cat[k]; }).filter(Boolean).join(' | '));
  var cat = '<div class="cat-wrap" style="margin-top:10px;font-size:8.5pt;"><div style="margin-bottom:6px;">Catatan Hasil Rekonsiliasi :</div>';
  var ttdSudahGabung = false;

  function barisMutasiTambahHTML(it, nomor) {
    if (it.rincian && it.rincian.length === 1) {
      return '<tr><td align="center" style="padding:2px 0;vertical-align:top;">' + nomor + '</td><td style="padding:2px 6px;vertical-align:top;font-size:10pt;">' + escapeHtmlApp(it.uraianTunggal || it.ur) + '</td><td align="right" style="padding:2px 0;vertical-align:top;white-space:nowrap;">' + rp2(it.rincian[0].nilai,it.rincian[0].desimal) + '</td></tr>';
    }
    var rows = '<tr><td align="center" style="padding:2px 0;vertical-align:top;">' + nomor + '</td><td style="padding:2px 6px;vertical-align:top;font-size:10pt;">' + escapeHtmlApp(it.ur) + '</td><td></td></tr>';
    rows += (it.rincian || []).map(function(r, idx) {
      return '<tr><td></td><td style="padding:1px 6px 1px 14px;vertical-align:top;font-size:10pt;">' + (idx + 1) + '. ' + escapeHtmlApp(r.nama) + '</td><td align="right" style="padding:1px 0;vertical-align:top;white-space:nowrap;">' + rp2(r.nilai,r.desimal) + '</td></tr>';
    }).join('');
    return rows;
  }

  // Jika ada Mutasi Kurang, tanda tangan melekat pada bagian akhirnya.
  // Jika tidak ada, tanda tangan melekat pada Mutasi Tambah terakhir.
  // Dengan demikian tanda tangan tidak dapat jatuh sendirian saat bagian atas lampiran meluas.
  if (lT.length) {
    var tambahTerakhir = lT[lT.length - 1];
    var daftarTambah = lK.length ? lT : lT.slice(0, -1);
    cat += '<table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:8px;">' + cgCat +
      '<tr style="font-weight:bold;"><td colspan="2" align="left" style="padding:4px 0 3px 8px;">MUTASI TAMBAH</td><td align="right">' + rp2(totT,digitMutasi(allRows,'t')) + '</td></tr>' +
      daftarTambah.map(function(it, i) { return barisMutasiTambahHTML(it, i + 1); }).join('') +
      '</table>';
    if (!lK.length) {
      cat += '<div style="page-break-inside:avoid;break-inside:avoid;"><table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:8px;">' + cgCat +
        barisMutasiTambahHTML(tambahTerakhir, lT.length) + '</table>' +
        (catGab ? '<div style="margin-top:4px;"><i>Catatan Tambahan: ' + catGab + '</i></div>' : '') + ttd + '</div>';
      ttdSudahGabung = true;
    }
  }

  if (lK.length) {
    var headK = lK.slice(0, -1), lastK = lK[lK.length - 1];
    cat += '<table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:0;">' + cgCat +
      '<tr style="font-weight:bold;"><td colspan="2" align="left" style="padding:4px 0 3px 8px;">MUTASI KURANG</td><td align="right">' + rp2(totK,digitMutasi(allRows,'k')) + '</td></tr>' +
      headK.map(function(it, i) { return barisMutasiKurangHTML(it, i + 1); }).join('') +
      '</table><div style="page-break-inside:avoid;break-inside:avoid;"><table style="width:100%;table-layout:fixed;border-collapse:collapse;margin-bottom:8px;">' + cgCat +
      barisMutasiKurangHTML(lastK, lK.length) + '</table>' +
      (catGab ? '<div style="margin-top:4px;"><i>Catatan Tambahan: ' + catGab + '</i></div>' : '') + ttd + '</div>';
    ttdSudahGabung = true;
  }

  if (!ttdSudahGabung) {
    cat += '<div style="page-break-inside:avoid;break-inside:avoid;">' + (catGab ? '<div style="margin-top:4px;"><i>Catatan Tambahan: ' + catGab + '</i></div>' : '') + ttd + '</div>';
  }

  cat += '</div>';

  return '<div class="pg"><div class="lamp-title">BERITA ACARA REKONSILIASI</div><div class="lamp-sub">'+escapeHtmlApp(la.no)+' &nbsp;&nbsp; '+escapeHtmlApp(la.nm)+'</div>' +
    '<table class="pgrid"><thead><tr><th rowspan="2" width="28">No</th><th rowspan="2">Uraian</th><th colspan="2">Nilai Perolehan (Rp)</th><th colspan="2">Hasil Rekonsiliasi</th><th rowspan="2" width="55">Ket.</th></tr>' +
    '<tr><th width="95">Tambah</th><th width="95">Kurang</th><th width="58">Disetujui<br>[√]</th><th width="58">Perbaikan<br>[√]</th></tr>' +
    '<tr class="col-num"><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th></tr></thead><tbody>'+mRows+'</tbody></table>'+cat+'</div>';
}


window.cetakSemua = function(mode) {
  mode = mode || 'print';
  var area = document.getElementById('print-area');
  if (!area) {
    alert('Area cetak tidak ditemukan. Muat ulang aplikasi dan coba kembali.');
    return;
  }
  try {
    if (!db || !db.skpd || !db.skpd.length) {
      alert('Belum ada Master SKPD. Impor Master SKPD terlebih dahulu sebelum mencetak paket BAR.');
      return;
    }
    var originalSkpdId = db.id.skpd;
    var group = groupBARForSkpd(originalSkpdId);
    var selectedMode = window.barMode || (group ? 'gabungan' : 'tunggal');
    var restoreGroupScope = null;
    if (group && selectedMode === 'gabungan') restoreGroupScope = siapkanScopeBARKelompok(group);
    var s = db.skpd.find(function(x){ return String(x.id)===String(db.id.skpd); }) || db.skpd[0];
    if (group && selectedMode === 'gabungan') s = Object.assign({},s,{nama:group.name});
    var p = db.pj || {};
    var identitas = identitasBARUntukCetak(s, p), kepala = identitas.kepalaSkpd, pengelola = identitas.pengurusPengelola;
    var sBAR = Object.assign({}, s, { ka:kepala.nama, kaNip:kepala.nip, kaGol:kepala.gol, jabatanBAR:kepala.jabatan });
    var pBAR = Object.assign({}, p, { kbNama:pengelola.nama, kbNip:pengelola.nip, kbGol:pengelola.gol, kbJabatan:pengelola.jabatan });
    var ttd = '<div class="ttd-wrap"><table class="ttd"><tr><td>PIHAK KEDUA<div class="ttd-space"></div><b>'+escapeHtmlApp(pBAR.kbNama || '')+'</b><br>NIP. '+escapeHtmlApp(pBAR.kbNip || '')+'</td><td>PIHAK PERTAMA<div class="ttd-space"></div><b>'+escapeHtmlApp(sBAR.ka || '')+'</b><br>NIP. '+escapeHtmlApp(sBAR.kaNip || '')+'</td></tr></table></div>';
    var h = buildHalamanBA(sBAR, pBAR, ttd) + buildLampRekap('1', 'Saldo Awal', false, ttd) + buildLampRekap('2', 'Saldo Akhir', true, ttd);
    [
      { no:3, k:'kib_a', nm:'Tanah', lra:'LRA Belanja Modal Tanah' },
      { no:4, k:'kib_b', nm:'Peralatan dan Mesin', lra:'LRA Belanja Peralatan dan Mesin' },
      { no:5, k:'kib_c', nm:'Gedung dan Bangunan', lra:'LRA Belanja Gedung dan Bangunan' },
      { no:6, k:'kib_d', nm:'Jalan, Irigasi dan Jaringan', lra:'LRA Belanja Jalan, Irigasi dan Jaringan' },
      { no:7, k:'kib_e', nm:'Aset Tetap Lainnya', lra:'LRA Belanja Aset Tetap Lainnya' },
      { no:8, k:'kib_f', nm:'Konstruksi Dalam Pengerjaan', lra:'LRA Belanja Konstruksi Dalam Pengerjaan' },
      { no:9, keys:['aset_rb','aset_tb','aset_mp'], nm:'Aset Lainnya', lra:'LRA Belanja Aset Lainnya' }
    ].forEach(function(la) { h += buildLampMatriks(la, ttd); });
    if (restoreGroupScope) { restoreGroupScope(); restoreGroupScope = null; }
    if (!h || !h.replace(/\s/g, '').length) {
      throw new Error('Isi dokumen BAR kosong. Periksa data dan fungsi pembentuk lampiran.');
    }
    area.innerHTML = h;    if (!area.innerHTML || !area.children.length) {
      throw new Error('Konten dokumen tidak berhasil dimuat ke area cetak.');
    }
    if (mode === 'preview') {
      area.classList.add('bar-preview-open');
      area.insertAdjacentHTML('afterbegin', '<div class="bar-preview-toolbar"><strong>Preview Paket BAR</strong><span>Seluruh dokumen dan 9 lampiran</span><button type="button" class="btn btn-p" onclick="cetakSemua(\'print\')">Cetak Paket BAR</button><button type="button" class="btn" onclick="tutupPreviewBAR()">Tutup Preview</button></div>');
      document.body.style.overflow = 'hidden';
      window.aturSkalaPreviewBAR();
      return;
    }
    area.classList.remove('bar-preview-open');
    document.body.style.overflow = '';
    window.onafterprint = function() {
      area.innerHTML = '';
      area.classList.remove('bar-preview-open');
      document.body.style.overflow='';
      window.onafterprint = null;
    };
    // Beri browser satu kesempatan menyelesaikan layout sebelum dialog cetak dibuka.
    window.requestAnimationFrame(function() {
      window.requestAnimationFrame(function() {
        try {
          window.focus();
          window.print();
        } catch (printError) {
          area.innerHTML = '';
          window.onafterprint = null;
          alert('Gagal membuka dialog cetak: ' + (printError && printError.message ? printError.message : printError));
        }
      });
    });
    if (typeof window.EREKON_RECORD_PRINT === 'function') {
      try { window.EREKON_RECORD_PRINT('Paket Berita Acara Rekonsiliasi BMD'); }
      catch (auditError) { console.warn('Audit cetak tidak tercatat:', auditError); }
    }
  } catch (err) {
    if (typeof restoreGroupScope === 'function') { try { restoreGroupScope(); } catch (restoreError) { console.error('Pemulihan scope BAR gagal:',restoreError); } }
    area.innerHTML = '';
    window.onafterprint = null;
    console.error('Gagal menyiapkan Paket BAR:', err);
    alert('Paket BAR belum dapat dicetak. Penyebab: ' + (err && err.message ? err.message : String(err)));
  }
};

window.aturSkalaPreviewBAR = function() {
  var area=document.getElementById('print-area');
  if(!area || !area.classList.contains('bar-preview-open')) return;
  var pages=area.querySelectorAll(':scope > .pg');
  var pageWidth=793.7; // 210 mm pada 96 dpi
  var scale=Math.min(1,Math.max(0.32,(window.innerWidth-12)/pageWidth));
  pages.forEach(function(page){
    page.style.setProperty('--bar-preview-scale',String(scale));
    page.style.marginBottom='18px';
  });
};
if(!window._barPreviewResizeBound){
  window.addEventListener('resize',function(){window.aturSkalaPreviewBAR();});
  window._barPreviewResizeBound=true;
}
window.tutupPreviewBAR = function() { var a=document.getElementById('print-area'); if(a){a.classList.remove('bar-preview-open');a.innerHTML='';} document.body.style.overflow=''; };
window.expJSON = function() {
  if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin'){alert('Hanya administrator yang dapat membuat backup seluruh data.');return;}
  if(typeof window.EREKON_WAIT_FOR_SAVE!=='function'){alert('Status penyimpanan Supabase belum dapat diperiksa. Muat ulang aplikasi lalu coba kembali.');return;}
  var button=document.querySelector('.bar-actions button[onclick="expJSON()"]');
  if(button){button.disabled=true;button.textContent='Menyiapkan backup...';}
  window.EREKON_WAIT_FOR_SAVE(function(ok,error){
    if(button){button.disabled=false;button.textContent='Backup dBase';}
    if(!ok){alert('Backup dibatalkan karena data terakhir belum terkonfirmasi tersimpan di Supabase. Periksa indikator penyimpanan, lalu coba lagi.'+(error&&error.message?'\\n'+error.message:''));return;}
    try{
      var now=new Date();var stamp=now.getFullYear()+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')+'-'+String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0')+String(now.getSeconds()).padStart(2,'0');
      var blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});var url=URL.createObjectURL(blob);var a=document.createElement('a');a.href=url;a.download='E-REKON-BMD-Backup-'+stamp+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);
      alert('Backup dBase berhasil dibuat. Simpan file ini di tempat aman di luar komputer ini.');
    }catch(err){alert('Backup gagal dibuat: '+(err&&err.message||err));}
  });
};
window.impJSON = function(e) {
  if(!window.EREKON_CURRENT_USER||window.EREKON_CURRENT_USER.role!=='admin'){alert('Hanya administrator yang dapat memulihkan backup data.');if(e&&e.target)e.target.value='';return;}
  var file = e && e.target && e.target.files && e.target.files[0];
  if (!file) {
    alert('Pilih file backup JSON terlebih dahulu.');
    return;
  }
  if (String(file.name || '').toLowerCase().indexOf('e-rekon-bmd-data') === 0) {
    alert('File e-rekon-bmd-data.json adalah data contoh/non-valid dan tidak boleh diimpor. Gunakan backup aplikasi yang dibuat melalui menu Backup dBase.');
    e.target.value = '';
    return;
  }

  var r = new FileReader();
  r.onload = function(ev) {
    var dataBaru;
    try {
      dataBaru = JSON.parse(ev.target.result);
    } catch (err) {
      alert('File backup tidak dapat dibaca: format JSON rusak atau tidak valid. Data aktif tidak diubah.');
      e.target.value = '';
      return;
    }

    if (!validasiStrukturDb(dataBaru)) {
      alert('Struktur file bukan backup E-REKON BMD yang sesuai. Data aktif tidak diubah.');
      e.target.value = '';
      return;
    }

    var simdaAktif = db.simda && Array.isArray(db.simda.rows) ? db.simda.rows : [];
    var simdaAktifTerimpor = simdaAktif.some(function(row) { return row && row.masterOnly !== true; });
    var simdaBackup = dataBaru.simda && Array.isArray(dataBaru.simda.rows) ? dataBaru.simda.rows : [];
    var simdaBackupTerimpor = simdaBackup.some(function(row) { return row && row.masterOnly !== true; });
    if ((db.skpd || []).length && !(dataBaru.skpd || []).length) {
      alert('Pemulihan dibatalkan. Backup ini tidak memiliki Master SKPD, sedangkan data aktif memilikinya.');
      e.target.value = '';
      return;
    }
    if (simdaAktifTerimpor && !simdaBackupTerimpor) {
      alert('Pemulihan dibatalkan. Backup ini tidak memiliki saldo SIMDA hasil impor, sedangkan data aktif memilikinya.');
      e.target.value = '';
      return;
    }

    if (!confirm('Muat backup ini dan ganti seluruh data yang sedang terbuka? Pastikan backup data saat ini sudah disimpan.')) {
      e.target.value = '';
      return;
    }

    var dbSebelumnya = db;
    try {
      db = dataBaru;
      db.simda = db.simda || { rows: [], fileName: '', importedAt: null };
      if (!Array.isArray(db.simda.rows)) db.simda.rows = [];
      if (!db.simda.rows.length && (db.skpd || []).length) {
        db.simda.rows = db.skpd.map(function(sk) {
          return {
            masterOnly: true, kode: sk.kode, nama_satker: sk.nama,
            tanah: 0, peralatan_mesin: 0, gedung_bangunan: 0,
            jalan_irigasi_jaringan: 0, aset_tetap_lainnya: 0,
            konstruksi_dalam_pengerjaan: 0, jumlah: 0, aset_rb: 0,
            aset_tb: 0, sewa: 0, pinjam_pakai: 0, pdam: 0,
            jumlah_aset_lainnya: 0, keterangan: ''
          };
        });
      }
      attachScopeGetters();
      sv();
      render();
      if(typeof window.EREKON_WAIT_FOR_SAVE!=='function')throw new Error('Konfirmasi penyimpanan Supabase tidak tersedia.');
      window.EREKON_WAIT_FOR_SAVE(function(ok,error){
        if(ok){alert('Restore dBase berhasil. Seluruh data hasil pemulihan telah dikonfirmasi tersimpan di Supabase.');return;}
        db=dbSebelumnya;attachScopeGetters();sv();render();
        alert('Restore dBase belum berhasil disimpan ke Supabase. Data sebelumnya dipulihkan di aplikasi. Periksa koneksi dan indikator penyimpanan. '+(error&&error.message?error.message:''));
      });
    } catch (err) {
      db = dbSebelumnya;
      attachScopeGetters();
      try { sv(); } catch (e) {}
      render();
      alert('Backup gagal diterapkan. Data sebelumnya dipulihkan dan tidak diganti.');
    }
    e.target.value = '';
  };
  r.onerror = function() {
    alert('File backup gagal dibaca oleh browser. Data aktif tidak diubah.');
    e.target.value = '';
  };
  r.readAsText(file);
};
render();
if (peringatanDataLokal) setTimeout(function() { alert(peringatanDataLokal); }, 0);
var logoEl = document.getElementById('sbLogo');
if (logoEl) logoEl.src = LOGO_SPN;


// ==================== HALAMAN LOGIN E-REKON BMD ====================
window.EREKON_APP_READY = true;
