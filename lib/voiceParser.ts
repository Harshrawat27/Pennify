// Turns a spoken sentence into { amount, title, note, isExpense }.
//
// Works in English, German, French and Japanese, e.g.
//   en  "Coffee 40"            "spent 12.50 on lunch note with Sam"
//   de  "Kaffee 4,50"          "12 Euro 50 Mittagessen Notiz mit Lisa"
//   fr  "Café 4,50"            "j'ai payé 12 euros pour le déjeuner"
//   ja  "コーヒー 450円"         "ランチに1200円使った メモ 会社の近く"
//
// iOS dictation writes most amounts as digits, so number words are only
// handled for English (the original behaviour).
import type { AppLanguage } from '@/lib/i18n';

export interface Parsed {
  amount: number;
  title: string;
  note: string;
  isExpense: boolean;
}

// ── English number words ─────────────────────────────────────────────────────

const WORD_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
};

function wordsToNumber(text: string): string {
  let result = text.replace(/\ba\b/g, 'one');
  result = result.replace(/\b([\w]+)\s+hundred(?:\s+and)?\s+([\w]+)\b/gi, (m, a, b) => {
    const aVal = WORD_NUMBERS[a.toLowerCase()];
    const bVal = WORD_NUMBERS[b.toLowerCase()];
    return aVal !== undefined && bVal !== undefined ? String(aVal * 100 + bVal) : m;
  });
  result = result.replace(/\b([\w]+)\s+hundred\b/gi, (m, a) => {
    const aVal = WORD_NUMBERS[a.toLowerCase()];
    return aVal !== undefined ? String(aVal * 100) : m;
  });
  result = result.replace(/\b([\w]+)\s+thousand\b/gi, (m, a) => {
    const aVal = WORD_NUMBERS[a.toLowerCase()];
    return aVal !== undefined ? String(aVal * 1000) : m;
  });
  result = result.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi,
    (m, tens, ones) => {
      const a = WORD_NUMBERS[tens.toLowerCase()];
      const b = WORD_NUMBERS[ones.toLowerCase()];
      return a !== undefined && b !== undefined ? String(a + b) : m;
    }
  );
  result = result.replace(
    /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/gi,
    (w) => {
      const val = WORD_NUMBERS[w.toLowerCase()];
      return val !== undefined ? String(val) : w;
    }
  );
  return result;
}

// ── Word lists per language (lowercase) ──────────────────────────────────────

interface LatinLang {
  noteWords: string[];
  incomeWords: string[]; // any of these → income
  fillers: string[]; // dropped from the title
  currencyWords: string[]; // dropped, and "12 euro 50" → 12.50
}

const LATIN: Record<'en' | 'de' | 'fr', LatinLang> = {
  en: {
    noteWords: ['note'],
    incomeWords: ['salary', 'paycheck', 'income', 'received', 'earned', 'got paid'],
    fillers: ['spent', 'spend', 'paid', 'pay', 'bought', 'buy', 'for', 'on', 'received',
      'earned', 'got', 'income', 'salary', 'i', 'the', 'my'],
    currencyWords: ['dollar', 'dollars', 'buck', 'bucks', 'euro', 'euros', 'pound', 'pounds',
      'rupee', 'rupees', 'yen', 'cents', 'cent'],
  },
  de: {
    noteWords: ['notiz', 'anmerkung'],
    incomeWords: ['gehalt', 'lohn', 'einnahme', 'einnahmen', 'erhalten', 'bekommen', 'verdient'],
    fillers: ['ich', 'habe', 'hab', 'für', 'fürs', 'ausgegeben', 'bezahlt', 'gezahlt',
      'gekauft', 'kaufen', 'auf', 'den', 'die', 'das', 'der', 'dem', 'einen', 'ein', 'eine',
      'beim', 'im', 'erhalten', 'bekommen', 'verdient', 'einnahme', 'gehalt', 'lohn'],
    currencyWords: ['euro', 'euros', 'eur', 'cent', 'dollar', 'franken', 'pfund'],
  },
  fr: {
    noteWords: ['note', 'remarque'],
    incomeWords: ['salaire', 'revenu', 'revenus', 'reçu', 'gagné', 'touché', 'versé'],
    fillers: ["j'ai", 'jai', 'je', 'ai', 'pour', 'dépensé', 'payé', 'acheté', 'au', 'aux',
      'à', 'le', 'la', 'les', 'un', 'une', 'du', 'des', 'de', "d'", 'reçu', 'gagné',
      'salaire', 'touché'],
    currencyWords: ['euro', 'euros', 'eur', 'centimes', 'centime', 'dollar', 'dollars', 'francs', 'franc'],
  },
};

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function toNumber(raw: string): number {
  // "12,50" / "12.50" / "1.200" (de thousands) / "1 200"
  let s = raw.replace(/\s/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  return parseFloat(s.replace(',', '.'));
}

function parseLatin(text: string, lang: 'en' | 'de' | 'fr'): Parsed | null {
  const L = LATIN[lang];
  // Keep the original casing for German/French (nouns are capitalized);
  // English number words need lowercase.
  let src = text.trim().replace(/[’`]/g, "'");
  if (lang === 'en') src = wordsToNumber(src.toLowerCase());
  if (!src) return null;
  const lc = (w: string) => w.toLowerCase().replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');

  // Split off the note ("… note with Sam")
  let words = src.split(/\s+/);
  let note = '';
  const noteIdx = words.findIndex((w) => L.noteWords.includes(lc(w)));
  if (noteIdx !== -1) {
    note = words.slice(noteIdx + 1).join(' ').trim();
    words = words.slice(0, noteIdx);
  }
  let core = words.join(' ');
  const coreLower = ' ' + core.toLowerCase() + ' ';
  const incomeWord = L.incomeWords.find((k) => coreLower.includes(' ' + k + ' '));
  const isExpense = !incomeWord;

  // "12 euro 50" → 12.50
  const cur = L.currencyWords.join('|');
  core = core.replace(new RegExp(`(\\d+)\\s*(?:${cur})\\s+(\\d{1,2})(?!\\d)`, 'i'), '$1.$2');
  core = core.replace(/[$€£₹¥]/g, ' ');

  const amountMatch = core.match(/\d{1,3}(?:[ .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/);
  if (!amountMatch) return null;
  const amount = toNumber(amountMatch[0]);
  if (isNaN(amount) || amount <= 0) return null;

  const drop = new Set([...L.fillers, ...L.currencyWords]);
  let title = core
    .replace(amountMatch[0], ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[,.;:]+|[,.;:]+$/g, ''))
    .filter((w) => w && !drop.has(w.toLowerCase()) && !/^\d+$/.test(w))
    .join(' ')
    .trim();
  // "received salary 3000" → title "Salary"
  if (!title && incomeWord) title = incomeWord;
  if (!title) return null;

  return { amount, title: capitalize(title), note, isExpense };
}

// ── Japanese ─────────────────────────────────────────────────────────────────

const JA_NOTE = ['メモ', 'めも'];
const JA_INCOME = ['給料', '給与', '収入', '入金', '受け取', 'もらった', '貰った', 'ボーナス', '報酬'];
// Removed from the title (longest first)
const JA_FILLERS = [
  '使いました', '払いました', '買いました', '使った', '払った', '支払った', '買った', '購入した',
  '購入', '支払い', 'もらった', '貰った', '受け取った', 'でした', 'です', 'ました',
  '円', 'えん', '¥', '￥',
];
const JA_PARTICLES = /^(に|で|を|は|が|の|と|へ|、|。)+|(に|で|を|は|が|の|と|へ|、|。)+$/g;

function parseJapanese(text: string): Parsed | null {
  let core = text.trim().replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0));
  if (!core) return null;

  let note = '';
  for (const w of JA_NOTE) {
    const i = core.indexOf(w);
    if (i !== -1) {
      note = core.slice(i + w.length).replace(/^[\s:：、]+/, '').trim();
      core = core.slice(0, i).trim();
      break;
    }
  }

  const isExpense = !JA_INCOME.some((k) => core.includes(k));

  // "1万2000円" / "3千円" / "1,200円" / "1200"
  let amount = NaN;
  let amountText = '';
  const man = core.match(/(\d+(?:\.\d+)?)万(\d+)?/);
  const sen = core.match(/(\d+)千(\d+)?/);
  const plain = core.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/);
  if (man) {
    amount = parseFloat(man[1]) * 10000 + (man[2] ? parseInt(man[2], 10) : 0);
    amountText = man[0];
  } else if (sen) {
    amount = parseInt(sen[1], 10) * 1000 + (sen[2] ? parseInt(sen[2], 10) : 0);
    amountText = sen[0];
  } else if (plain) {
    amount = parseFloat(plain[0].replace(/,/g, ''));
    amountText = plain[0];
  }
  if (isNaN(amount) || amount <= 0) return null;

  let title = core.replace(amountText, ' ');
  for (const f of JA_FILLERS) title = title.split(f).join(' ');
  for (const k of JA_INCOME) title = title.split(k).join(' ' + k + ' '); // keep 給料 etc. as title
  title = title
    .split(/\s+/)
    .map((p) => p.replace(JA_PARTICLES, ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!title) return null;

  return { amount, title, note, isExpense };
}

export function parseVoiceInput(text: string, lang: AppLanguage): Parsed | null {
  if (lang === 'ja') return parseJapanese(text);
  return parseLatin(text, lang);
}
