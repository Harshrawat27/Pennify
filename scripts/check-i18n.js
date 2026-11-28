#!/usr/bin/env node
// Checks the translation files against English (lib/i18n/locales/en.json):
//  - every key exists in every language (with the right plural forms)
//  - {{placeholders}}, {x} widget tokens and <tags> match English
//  - flags German strings that are much longer than English (may get cut off)
// Usage: node scripts/check-i18n.js   (exits with 1 on errors)
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'lib', 'i18n', 'locales');
const load = (l) => JSON.parse(fs.readFileSync(path.join(dir, `${l}.json`), 'utf8'));
const en = load('en');

const PLURAL = { de: ['one', 'other'], fr: ['one', 'other'], ja: ['other'] };
const ORDINAL = { de: ['other'], fr: ['one', 'other'], ja: ['other'] };
const base = (k) => k.replace(/_(ordinal_)?(zero|one|two|few|many|other)$/, '');
const placeholders = (s) =>
  [...new Set([...s.matchAll(/\{\{\s*(\w+)\s*\}\}|\{(\w)\}/g)].map((m) => m[1] || m[2]))].sort().join(',');
const tags = (s) => (s.match(/<\/?\w+>/g) || []).sort().join(',');

let errors = 0;
let warnings = 0;
for (const lang of ['de', 'ja', 'fr']) {
  const tr = load(lang);
  for (const [ns, keys] of Object.entries(en)) {
    const groups = {};
    for (const [k, v] of Object.entries(keys)) (groups[base(k)] ||= []).push([k, v]);
    for (const [b, items] of Object.entries(groups)) {
      const ref = items[items.length - 1][1];
      const isOrdinal = items.some(([k]) => k.includes('_ordinal_'));
      const isPlural = !isOrdinal && items.some(([k]) => /_(one|other)$/.test(k));
      const need = isOrdinal
        ? ORDINAL[lang].map((c) => `${b}_ordinal_${c}`)
        : isPlural
          ? PLURAL[lang].map((c) => `${b}_${c}`)
          : [b];
      for (const k of need) {
        const v = tr[ns]?.[k];
        if (typeof v !== 'string') {
          console.error(`✗ ${lang}: missing ${ns}.${k}`);
          errors++;
          continue;
        }
        const countish = isPlural || isOrdinal;
        if (!countish && placeholders(v) !== placeholders(ref)) {
          console.error(`✗ ${lang}: placeholders differ in ${ns}.${k}: "${v}"`);
          errors++;
        }
        if (tags(v) !== tags(ref)) {
          console.error(`✗ ${lang}: tags differ in ${ns}.${k}: "${v}"`);
          errors++;
        }
        if (lang === 'de' && ref.length < 25 && v.length > Math.max(18, ref.length * 1.8)) {
          console.warn(`! de: long label ${ns}.${k} (${ref.length} → ${v.length}): "${v}"`);
          warnings++;
        }
      }
    }
  }
}
console.log(errors ? `\n${errors} error(s), ${warnings} warning(s)` : `✓ All translations complete (${warnings} length warning(s))`);
process.exit(errors ? 1 : 0);
