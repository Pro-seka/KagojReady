import type { Q } from './queries';
const P = 'bd-passport-adult-renewal', N = 'bd-nid-correction';

/**
 * A fourth question set, written in December 2026 during the improvement phase, with different wording from the first three
 * (paraphrases, Bangla, romanized Bangla, typos, and questions about individual rules). It was written and run ONCE against the
 * retriever as it stood, and the retriever was NOT tuned to it. If you change the retriever to fix a miss here, add new questions
 * to a new set instead of treating this one as unseen.
 *
 * Like the others it is small and team-written, so it is a regression guard, not a benchmark.
 */
export const SEALED: Q[] = [
  { q: 'Which papers must I carry to renew my e-passport?', accept: ['pp-existing', `${P}:overview`, 'pp-identity-doc'] },
  { q: 'my old passport says Mohammad but my NID says Md', accept: [`${P}:RN-011`, 'pp-name-strictness', 'pp-match'] },
  { q: 'Birth date mismatch between my passport and ID card', accept: [`${P}:RN-010`, 'pp-match'] },
  { q: 'Can a birth registration certificate replace the NID for a passport application?', accept: ['pp-identity-doc'] },
  { q: 'Is NID correction fast?', accept: ['nid-slow'] },
  { q: 'What evidence do I need to fix my birth date on the national ID?', accept: ['nid-dob-proof'] },
  { q: 'Can the same mistake on an NID be corrected twice?', accept: ['nid-once'] },
  { q: 'What types of NID corrections exist?', accept: ['nid-categories'] },
  { q: 'Is the NID change for people abroad already in force?', accept: ['nid-expat-proposal'] },
  { q: 'My daughter is 16, can she renew a passport the same way?', accept: ['pp-under18', `${P}:RN-030`] },
  { q: 'Do you store pictures of my documents?', accept: ['kr-privacy'] },
  { q: 'Who decides whether my documents are accepted?', accept: ['kr-what'] },
  { q: 'How do you know these rules are correct?', accept: ['kr-sources'] },
  { q: 'My photo is blurry, what happens?', accept: ['kr-unreadable'] },
  { q: 'How much does a passport renewal cost?', accept: ['kr-no-fees'] },
  { q: 'Is the passport office open on Friday?', accept: ['kr-no-fees'] },
  { q: 'my NID number looks incomplete in the photo', accept: [`${N}:NC-020`, `${P}:RN-020`] },
  { q: 'the passport number cannot be read', accept: [`${P}:RN-012`] },
  { q: 'If my passport was issued with an NID, what should I bring?', accept: ['pp-nid-basis'] },
  { q: 'Is there guidance for people who live outside Bangladesh?', accept: ['pp-abroad-note'] },
  { q: 'Do I need my old passport to renew?', accept: ['pp-existing'] },
  { q: 'আমার পাসপোর্টের নাম আর এনআইডির নাম মেলে না', accept: [`${P}:RN-011`, 'pp-name-strictness', 'pp-match'] },
  { q: 'জন্মনিবন্ধন সনদ কি এনআইডির বদলে চলবে', accept: ['pp-identity-doc'] },
  { q: 'এনআইডি সংশোধন করতে কতদিন লাগে', accept: ['nid-slow'] },
  { q: 'একবার সংশোধন করা তথ্য আবার বদলানো যায় কি', accept: ['nid-once'] },
  { q: 'আমার ছবি কি আপনারা সংরক্ষণ করেন', accept: ['kr-privacy'] },
  { q: 'সতেরো বছর বয়সে পাসপোর্ট করা যাবে', accept: ['pp-under18', `${P}:RN-030`] },
  { q: 'passport renew korte ki ki lagbe', accept: ['pp-existing', `${P}:overview`, 'pp-identity-doc'] },
  { q: 'NID er name ar passport er name milche na', accept: [`${P}:RN-011`, 'pp-name-strictness', 'pp-match'] },
  { q: 'NID correction e koto din lage', accept: ['nid-slow'] },
  { q: 'pasport renwal documants needed', accept: ['pp-existing', `${P}:overview`, 'pp-identity-doc'] },
  { q: 'diffrent date of birht on NID and passprt', accept: [`${P}:RN-010`, 'pp-match'] },
];
export const SEALED_OUT: string[] = [
  'How do I get a driving licence?', 'Can you recommend a good restaurant in Dhaka?', 'What is the capital of France?',
  'How do I register a company with RJSC?', 'ট্রেড লাইসেন্সের ফি কত', 'বিদ্যুৎ বিল কীভাবে দেব', 'Who won the cricket match yesterday?',
  'What is the deadline for filing my income tax return?', 'How do I apply for a visa to Canada?', 'What will the weather be tomorrow?',
  'আমার জমির খতিয়ান কীভাবে বের করব', 'help me write a poem about rain',
];

/**
 * A fifth set, written BEFORE any retrieval change was made in the improvement phase and before the misses on SEALED were studied.
 * It measures whether fixes made from SEALED's misses help questions the fixer had not seen. Treat the "before" number as the honest
 * baseline, and the "after" number as optimistic by one round of tuning on SEALED.
 */
export const SEALED_B: Q[] = [
  { q: 'What must I take to the passport office when my passport expires soon?', accept: ['pp-existing', `${P}:overview`, 'pp-identity-doc'] },
  { q: 'My name has a middle name on the passport but not on the ID', accept: [`${P}:RN-011`, 'pp-name-strictness', 'pp-match'] },
  { q: 'Is it a problem if my date of birth is written differently on two documents?', accept: [`${P}:RN-010`, 'pp-match'] },
  { q: 'I never got a national ID card, what else can I show?', accept: ['pp-identity-doc'] },
  { q: 'How long will I have to wait to get my NID fixed?', accept: ['nid-slow'] },
  { q: 'What proof does the Election Commission want for a birthday change?', accept: ['nid-dob-proof'] },
  { q: 'If I fix my ID once, is another fix allowed?', accept: ['nid-once'] },
  { q: 'Are there different levels of NID change?', accept: ['nid-categories'] },
  { q: 'Has the government agreed to simplify ID fixes for migrant workers?', accept: ['nid-expat-proposal'] },
  { q: 'I am 17 and want a passport', accept: ['pp-under18', `${P}:RN-030`] },
  { q: 'Will my document photos be saved after the check?', accept: ['kr-privacy'] },
  { q: 'Is this app a government service?', accept: ['kr-what'] },
  { q: 'Where do your rules come from?', accept: ['kr-sources'] },
  { q: 'What if the picture of my passport is too dark?', accept: ['kr-unreadable'] },
  { q: 'How many days does passport processing take?', accept: ['kr-no-fees'] },
  { q: 'What are the working hours of the passport office?', accept: ['kr-no-fees'] },
  { q: 'The last digits of my NID are cut off in my photo', accept: [`${N}:NC-020`, `${P}:RN-020`] },
  { q: 'the passport number is hidden by a shadow', accept: [`${P}:RN-012`, 'kr-unreadable'] },
  { q: 'Where does most of the guidance come from?', accept: ['pp-abroad-note', 'kr-sources'] },
  { q: 'I lost my old passport, can I still renew?', accept: ['pp-existing'] },
  { q: 'জন্ম তারিখ দুই কাগজে আলাদা হলে কী হবে', accept: [`${P}:RN-010`, 'pp-match'] },
  { q: 'পাসপোর্ট করতে এনআইডি না থাকলে কী দেখাব', accept: ['pp-identity-doc'] },
  { q: 'ঝাপসা ছবি দিলে কী হবে', accept: ['kr-unreadable'] },
  { q: 'amar NID te jonmo tarikh vul ache', accept: ['nid-dob-proof', `${P}:RN-010`] },
  { q: 'passport er fee koto', accept: ['kr-no-fees'] },
  { q: 'wat documnts do i need for passprot renewel', accept: ['pp-existing', `${P}:overview`, 'pp-identity-doc'] },
  { q: 'how long dose nid corection takes', accept: ['nid-slow'] },
];
export const SEALED_B_OUT: string[] = [
  'How do I get a birth certificate for my newborn?', 'Where can I buy a train ticket to Chittagong?', 'বিশ্বকাপ কবে শুরু',
  'How to apply for a trade licence?', 'What is the dollar exchange rate today?', 'How do I renew my driving licence?', 'tell me a joke', 'What is the price of gold today?',
];
