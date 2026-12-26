import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tr, trf, getLang, setLang, nextLang, langLabel, langCode, I18N_LANGS} from '../app/i18n.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const appJs = read('app/app.js');
const i18nJs = read('app/i18n.js');

function dictKeys(name){
  const body = i18nJs.slice(i18nJs.indexOf(`const ${name}={`)+`const ${name}={`.length, i18nJs.indexOf('\n};', i18nJs.indexOf(`const ${name}={`)));
  return new Set([...body.matchAll(/'((?:[^'\\]|\\.)*)':/g)].map(m => m[1]));
}

const keyRe = /\btrf?\('((?:[^'\\]|\\.)*)'/g;
// Source strings may be written with \uXXXX escapes; decode before comparing
// with dictionary keys, which use real letters.
const decodeKey = raw => raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
function usedKeys(source){
  return new Set([...source.matchAll(keyRe)].map(m => decodeKey(m[1])));
}

test('tr returns the exact Vietnamese source when no translation exists', () => {
  const fresh = 'Chuỗi chưa có trong từ điển — giữ nguyên văn.';
  assert.equal(tr(fresh), fresh);
  assert.equal(tr(fresh, 'en'), fresh);
  assert.equal(tr(fresh, 'it'), fresh);
});

test('tr translates seeded keys and falls back for the base language', () => {
  assert.equal(tr('Ng\u00e2n h\u00e0ng c\u00e2u h\u1ecfi', 'en'), 'Question bank');
  assert.equal(tr('Ng\u00e2n h\u00e0ng c\u00e2u h\u1ecfi', 'it'), 'Banca domande');
  assert.equal(tr('Ng\u00e2n h\u00e0ng c\u00e2u h\u1ecfi', 'vi'), 'Ng\u00e2n h\u00e0ng c\u00e2u h\u1ecfi');
  assert.equal(tr('Ph\u00f2ng thi', 'en'), 'Exam room');
});

test('trf replaces {placeholders} in translated and fallback strings', () => {
  assert.equal(trf('V\u00f2ng c\u00f2n {n} c\u00e2u', {n: 5}, 'en'), 'V\u00f2ng c\u00f2n 5 c\u00e2u');
  assert.equal(trf('C\u00f2n {n}/{t} trong v\u00f2ng', {n: 7, t: 80}, 'it'), 'C\u00f2n 7/80 trong v\u00f2ng');
});

test('the language preference is a guarded per-browser setting', () => {
  // Node has no localStorage: the guards must hold the default language.
  assert.equal(getLang(), 'vi');
  assert.doesNotThrow(() => setLang('en'));
  assert.equal(getLang(), 'vi');
  assert.equal(nextLang(), 'en');
  assert.deepEqual(I18N_LANGS, ['vi', 'en', 'it']);
  assert.equal(langCode('it'), 'IT');
  assert.equal(langLabel('en'), 'English');
});

test('every wrapped UI string has both an English and an Italian entry', () => {
  const en = dictKeys('EN');
  const it = dictKeys('IT');
  const sources = ['app/app.js', 'app/casino-roll.js', 'app/roulette.js', 'app/projector.js'];
  let used = new Set();
  for (const src of sources){
    used = new Set([...used, ...usedKeys(read(src))]);
  }
  // Values passed as tr(V.x) and tr(STATUS[...]) at runtime are not statically
  // visible; the shared label map and the status map must be covered too.
  const vBody = appJs.slice(appJs.indexOf('const V={'), appJs.indexOf('};', appJs.indexOf('const V={')));
  for (const m of vBody.matchAll(/:'((?:[^'\\]|\\.)*)'/g)) used.add(decodeKey(m[1]));
  const statusBody = appJs.slice(appJs.indexOf('const STATUS={'), appJs.indexOf('};', appJs.indexOf('const STATUS={')));
  for (const m of statusBody.matchAll(/:'((?:[^'\\]|\\.)*)'/g)) used.add(decodeKey(m[1]));
  const auditBody = appJs.slice(appJs.indexOf('const AUDIT_LABELS={'), appJs.indexOf('};', appJs.indexOf('const AUDIT_LABELS={')));
  for (const m of auditBody.matchAll(/:'((?:[^'\\]|\\.)*)'/g)) used.add(decodeKey(m[1]));

  const missingEn = [...used].filter(k => !en.has(k));
  const missingIt = [...used].filter(k => !it.has(k));
  assert.deepEqual(missingEn, [], `missing English entries: ${missingEn.slice(0, 5).join(' | ')}`);
  assert.deepEqual(missingIt, [], `missing Italian entries: ${missingIt.slice(0, 5).join(' | ')}`);
});

test('every surface carries a language switcher wired to the shared preference', () => {
  const surfaces = [
    ['app/app.js', 'cover + studio topbar'],
    ['app/roulette.js', 'roulette bar'],
    ['app/projector.js', 'projector bar'],
  ];
  for (const [src, label] of surfaces){
    const text = read(src);
    // The studio and roulette render the attribute in HTML; the projector builds
    // its toggle through dataset, so both wiring forms are accepted.
    assert.ok(/data-act="lang"|dataset\.act='lang'/.test(text), `${label} must render a lang button`);
    assert.ok(text.includes('setLang(nextLang())'), `${label} must cycle the shared language`);
  }
  // The cover and topbar switchers translate their own tooltip.
  assert.ok(appJs.includes("tr('Ng\u00f4n ng\u1eef hi\u1ec3n th\u1ecb')"), 'the lang tooltip must be translatable');
});

test('the language module stays a leaf with no imports', () => {
  // Only import statements count; the word "import" appears inside English
  // translations, always inside a string literal, never at line start.
  assert.ok(!/(?:^|\n)\s*import\s/.test(i18nJs), 'i18n.js must not import anything so the answer-free projector keeps its boundary');
});
