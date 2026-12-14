import { toAsciiDigits } from '../normalize/digits';

/**
 * Number grounding for model answers.
 *
 * A fee, a deadline or a count in an answer must appear, as a whole number, in the passages the answer cites.
 * Comparing whole numbers (not substrings) matters: "2 working days" must not pass because the source says "21",
 * and "3450" must match a source that writes "3,450" or "34,500" must not match "3,450".
 */

// 3,450 and 12,345,678 (western grouping) or 1,00,000 and 12,34,567 (lakh grouping). Lists such as "10,20,30" are not grouped numbers.
const GROUPED = /\b\d{1,3}(?:,\d{3})+(?!\d)|\b\d{1,2}(?:,\d{2})+,\d{3}(?!\d)/g;

const canon = (n: string): string => {
  const [i, f = ''] = n.split('.');
  const ii = i.replace(/^0+(?=\d)/, '');
  const ff = f.replace(/0+$/, '');
  return ff ? `${ii}.${ff}` : ii;
};

/** Every number in the text as a canonical string: digits in any script, thousands separators removed, leading and trailing zeros normalised. */
export function numberTokens(s: string): string[] {
  const t = toAsciiDigits(s).replace(GROUPED, (m) => m.replace(/,/g, ''));
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map(canon);
}

// "one" is left out on purpose: it is a pronoun far more often than a quantity ("no one", "one of the documents").
const WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000, lakh: 100000, crore: 10000000,
};
const WORD_RE = new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b`, 'gi');

/**
 * Numbers (and English number words) in `answer` that the evidence never states. Empty means every number is grounded.
 * Bangla number words are not checked: common words such as "এক" are mostly articles, so checking them would refuse good answers.
 */
export function ungroundedNumbers(answer: string, evidence: string): string[] {
  const have = new Set(numberTokens(evidence));
  const evidenceLower = evidence.toLowerCase();
  const bad: string[] = [];
  for (const n of numberTokens(answer)) if (!have.has(n)) bad.push(n);
  for (const m of answer.matchAll(WORD_RE)) {
    const w = m[1].toLowerCase();
    if (!new RegExp(`\\b${w}\\b`).test(evidenceLower) && !have.has(String(WORDS[w]))) bad.push(w);
  }
  return bad;
}
