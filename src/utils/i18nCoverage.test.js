// Guards two translation mistakes that are invisible in code review and obvious to a visitor:
//   1. An Arabic plural key written only as key_one / key_other. Arabic has separate forms for 2, 3–10 and 11–99, so for
//      those counts i18next finds no Arabic string and silently shows the FRENCH one ("3 projets publiés" on an Arabic page).
//   2. A string added for one language only.
// It reads the translation files as text (they are plain data), so nothing has to be bundled or rendered.
const fs = require('fs');
const path = require('path');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const main = read('i18n.js');
const design = read('i18n.design.js');

const section = (text, startRe) => { const i = text.search(startRe); return i < 0 ? '' : text.slice(i); };
const keysIn = text => { const set = new Set(); const re = /"([^"\n]+)"\s*:\s*"/g; let m; while ((m = re.exec(text))) set.add(m[1]); return set; };

const arabic = new Set([...keysIn(section(main, /\n      ar: \{/)), ...keysIn(section(design, /\n  ar: \{/))]);
const french = new Set([...keysIn(section(main, /\n      fr: \{/).split(/\n      ar: \{/)[0]), ...keysIn(section(design, /\n  fr: \{/).split(/\n  en: \{/)[0])]);
const english = new Set([...keysIn(section(main, /\n      en: \{/).split(/\n      fr: \{/)[0]), ...keysIn(section(design, /\n  en: \{/).split(/\n  ar: \{/)[0])]);

test('the translation files were found and parsed', () => {
  expect(arabic.size).toBeGreaterThan(1500);
  expect(french.size).toBeGreaterThan(1500);
  expect(english.size).toBeGreaterThan(1500);
});

test('every Arabic plural key has a form for counts 2, 3–10 and 11–99', () => {
  const forms = new Map();
  for (const k of arabic) {
    const m = k.match(/^(.*)_(zero|one|two|few|many|other)$/);
    if (m) { if (!forms.has(m[1])) forms.set(m[1], new Set()); forms.get(m[1]).add(m[2]); }
  }
  // auth.doc_sides is only ever 1 or 2 (front / front and back of a document).
  const ALLOWED = new Set(['auth.doc_sides']);
  const broken = [...forms].filter(([base, f]) => !ALLOWED.has(base) && !arabic.has(base) && !(f.has('two') && f.has('few') && f.has('many'))).map(([base]) => base);
  expect(broken).toEqual([]);
});

test('the strings added for the client dashboard, dialogs, payment panel and chat exist in French, English and Arabic', () => {
  const mine = /^(cdash\.|pp\.|prp\.opt\.|prp\.budget_(less|more)$|prp\.published_rel$|mgc\.err_|nav\.msgs_|fl\.)/;
  const base = k => k.replace(/_(zero|one|two|few|many|other)$/, '');
  const names = set => new Set([...set].filter(k => mine.test(k)).map(base));
  const fr = names(french), en = names(english), ar = names(arabic);
  expect(fr.size).toBeGreaterThan(80);
  expect([...fr].filter(k => !en.has(k))).toEqual([]);
  expect([...fr].filter(k => !ar.has(k))).toEqual([]);
  expect([...en].filter(k => !fr.has(k))).toEqual([]);
});
