import { toAsciiDigits } from '../normalize/digits';

const EN_NUM: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17 };
const BN_NUM: Record<string, number> = { 'দশ': 10, 'এগারো': 11, 'বারো': 12, 'তেরো': 13, 'চৌদ্দ': 14, 'পনেরো': 15, 'ষোল': 16, 'ষোলো': 16, 'সতেরো': 17, 'সতের': 17 };
const EN_WORDS = Object.keys(EN_NUM).join('|'), BN_WORDS = Object.keys(BN_NUM).join('|');

/**
 * A person who says how old they (or their child) are is asking about the under-18 rules without using the word "minor".
 * An explicit age statement below 18 is replaced by the word "minor" so the question can find the under-18 passages.
 * Only clear statements count ("I am 17", "16 years old", "বয়স ১৭", "সতেরো বছর বয়সে"). A bare number never does,
 * so "a 5 year passport" and "validity is 10 years" are left alone. Ages of 18 and over are left alone too.
 */
export function replaceMinorAge(query: string): string {
  const q = toAsciiDigits(query);
  const under18 = (n: string, table: Record<string, number>) => { const v = /^\d+$/.test(n) ? Number(n) : table[n.toLowerCase()]; return v >= 1 && v <= 17; };
  const sub = (re: RegExp, table: Record<string, number>, s: string) => s.replace(re, (m, n: string) => (under18(n, table) ? ' minor under 18 ' : m));
  let out = q;
  out = sub(/\b(?:i am|i'm|im|aged?)\s+(\d{1,2})\b(?:\s*(?:years?|yrs?)(?:\s*old)?)?/gi, EN_NUM, out);
  out = sub(new RegExp(`\\b(?:i am|i'm|im|aged?)\\s+(${EN_WORDS})\\b(?:\\s*years?(?:\\s*old)?)?`, 'gi'), EN_NUM, out);
  // "my daughter is 16": a relative named before the age. Spans of time ("my son is 3 days late") are not ages.
  out = sub(/\b(?:daughter|son|child|kid|boy|girl|brother|sister)\s+(?:is|was)\s+(\d{1,2})\b(?!\s*(?:days?|weeks?|months?|%|taka))/gi, EN_NUM, out);
  out = sub(/\b(\d{1,2})[\s-]*(?:years?|yrs?)[\s-]*old\b/gi, EN_NUM, out);
  out = sub(new RegExp(`\\b(${EN_WORDS})[\\s-]*years?[\\s-]*old\\b`, 'gi'), EN_NUM, out);
  out = sub(/(\d{1,2})\s*বছর\s*বয়স\S*/g, BN_NUM, out);
  out = sub(new RegExp(`(${BN_WORDS})\\s*বছর\\s*বয়স\\S*`, 'g'), BN_NUM, out);
  out = sub(/বয়স\s*(\d{1,2})/g, BN_NUM, out);
  return out;
}
