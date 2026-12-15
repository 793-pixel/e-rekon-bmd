const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("index.html", "utf8");
const app = fs.readFileSync("script.js", "utf8");

assert.match(app, /function vAwal\(\)[\s\S]*?var isAdmin = !!window\.EREKON_CURRENT_USER && window\.EREKON_CURRENT_USER\.role === 'admin';[\s\S]*?isAdmin \? '<div class="import-tools">/);
assert.match(app, /function vSaldoSimda\(\)[\s\S]*?var isAdmin = !!window\.EREKON_CURRENT_USER && window\.EREKON_CURRENT_USER\.role === 'admin';[\s\S]*?\$\{isAdmin \? \`<div class="import-tools"/);
assert.match(app, /Impor Excel SIMDA[\s\S]*?Hapus Data SIMDA/);
assert.match(app, /function vAkhir\(\)[\s\S]*?isAdmin && !simdaImported\?/);
assert.doesNotMatch(app, /Mode lihat saja: operator tidak memiliki izin mengubah data pada modul ini\./);
assert.match(app, /viewReadOnly\.indexOf\(view\) !== -1[\s\S]*?querySelectorAll\('input,select,textarea,button'\)\.forEach\(function\(control\) \{ control\.disabled = true; \}\)/);
assert.match(app, /currentUser\.role === 'operator'[\s\S]*?\['master_skpd','master_pejabat','users'\]/);
assert.match(html, /var masterNav=document\.getElementById\('group-master'\); if\(masterNav\) masterNav\.style\.display=user\.role==='admin'\?'':'none';/);
assert.match(html, /if\(user\.role==='admin'\)\{[\s\S]*?\[reset,load,save\]/);
assert.match(html, /else\{[\s\S]*?\[reset,load,save\]\.forEach\(function\(item\)\{if\(item&&item\.parentNode\)item\.parentNode\.removeChild\(item\);\}\);/);

process.stdout.write("Operator UI restrictions passed.\n");
