import { tokenize } from './tokenize';

/** Words that mean the same thing in this domain, in English and Bangla (including common Bangla inflections). Used on the query side only. */
const GROUPS: string[][] = [
  ['renew', 'renewal', 'extend', 'extension', 'reissue', 're-issue', 'নবায়ন', 'নবায়নের', 'মেয়াদ বাড়ানো'],
  ['correct', 'correction', 'amend', 'amendment', 'fix', 'change', 'modify', 'update', 'edit', 'alter', 'rectify', 'সংশোধন', 'mistake', 'mistakes', 'error', 'typo', 'ভুল', 'ঠিক', 'পরিবর্তন', 'বদল', 'বদলাতে', 'বদলান', 'শুধরে'],
  ['mismatch', 'different', 'differ', 'inconsistent', 'wrong', 'incorrect', 'unequal', 'অমিল', 'আলাদা', 'মিলছে', 'মিলতে', 'মিল', 'একরকম', 'ভিন্ন', 'problem', 'written', 'spelled', 'spelling', 'spelt', 'two', 'both', 'বানান'],
  ['birth', 'dob', 'born', 'জন্ম', 'জন্মতারিখ'],
  ['certificate', 'sertificate', 'সনদ', 'সার্টিফিকেট', 'প্রত্যয়নপত্র'],
  ['document', 'documents', 'paper', 'papers', 'proof', 'evidence', 'কাগজ', 'কাগজপত্র', 'প্রমাণ', 'জিনিস'],
  ['blurry', 'blur', 'dark', 'darker', 'cut', 'hidden', 'obscured', 'unclear', 'unreadable', 'focus', 'fuzzy', 'dim', 'glare', 'shadow', 'ঝাপসা', 'অস্পষ্ট', 'ঝলক'],
  ['photo', 'picture', 'pictures', 'image', 'images', 'scan', 'ছবি', 'ফটো'],
  ['store', 'stored', 'keep', 'kept', 'save', 'saved', 'retain', 'server', 'servers', 'জমা', 'সংরক্ষণ', 'রাখে', 'রাখেন', 'রেখে', 'রাখ', 'সার্ভারে'],
  ['price', 'cost', 'fee', 'fees', 'charge', 'much', 'টাকা', 'ফি', 'খরচ', 'দাম', 'কত'],
  ['abroad', 'overseas', 'expat', 'expatriate', 'expatriates', 'diaspora', 'nrb', 'outside', 'foreign', 'migrant', 'migrants', 'workers', 'emigrant', 'প্রবাস', 'প্রবাসে', 'প্রবাসী', 'প্রবাসীদের', 'বিদেশ', 'বিদেশে', 'এনআরবি'],
  ['nid', 'id', 'identity', 'এনআইডি', 'এনআইডির', 'পরিচয়পত্র', 'আইডি'],
  ['minor', 'child', 'children', 'kid', 'underage', 'daughter', 'son', 'teen', 'teenager', 'শিশু', 'নাবালক', 'কম বয়সী', 'কম বয়সীদের'],
  ['slow', 'fast', 'quick', 'quickly', 'speed', 'processing', 'long', 'weeks', 'months', 'years', 'delay', 'wait', 'duration', 'অপেক্ষা', 'মাস', 'বছর', 'সময়', 'দেরি', 'কতদিন', 'দিন', 'day', 'days'],
  ['official', 'government', 'approval', 'approved', 'approve', 'decision', 'decide', 'decides', 'accept', 'accepted', 'authority', 'authorities', 'final', 'সরকারি', 'অনুমোদন', 'সিদ্ধান্ত'],
  ['source', 'sources', 'come', 'comes', 'based', 'basis', 'reference', 'trust', 'trusted', 'reliable', 'website', 'site', 'portal', 'origin', 'সূত্র', 'ওয়েবসাইট'],
  ['twice', 'again', 'another', 'second', 'once', 'repeat', 'repeatedly', 'আরেকবার', 'দুইবার', 'আবার', 'দ্বিতীয়বার', 'একবার'],
  ['need', 'require', 'required', 'bring', 'carry', 'take', 'show', 'submit', 'provide', 'present', 'দেখাব', 'দেখাতে', 'দেখান', 'লাগে', 'লাগবে', 'চাই', 'নিতে', 'নিয়ে', 'যেতে'],
  ['relax', 'relaxation', 'ease', 'easier', 'simplify', 'simplified', 'simpler', 'agreed', 'announce', 'announced', 'reform', 'relief', 'concession', 'benefit', 'proposal', 'সুবিধা', 'ছাড়', 'প্রস্তাব'],
  ['lost', 'missing', 'without', 'never', 'lack', 'lacking', 'misplaced', 'absent', 'হারিয়ে', 'হারানো', 'নেই'],
  ['issue', 'issued', 'get', 'got', 'obtain', 'obtained', 'receive', 'received', 'জারি'],
  ['instead', 'else', 'alternative', 'replace', 'replaces', 'substitute', 'বদলে', 'পরিবর্তে', 'বিকল্প'],
  ['hours', 'open', 'opens', 'closed', 'timing', 'schedule', 'friday', 'weekend', 'holiday', 'খোলা', 'বন্ধ', 'সময়সূচি'],
  ['name', 'mohammad', 'mohammed', 'muhammad', 'mohd', 'md', 'মোহাম্মদ', 'মুহাম্মদ', 'মোঃ', 'মো', 'নাম'],
];

const byTerm = new Map<string, Set<string>[]>();
for (const g of GROUPS) {
  const stems = new Set(g.flatMap((w) => tokenize(w)));
  for (const s of stems) { const list = byTerm.get(s) ?? []; list.push(stems); byTerm.set(s, list); }
}
/** The query term plus everything that means the same thing. */
export function expandTerm(term: string): string[] {
  const out = new Set([term]); for (const g of byTerm.get(term) ?? []) for (const s of g) out.add(s);
  return [...out];
}
