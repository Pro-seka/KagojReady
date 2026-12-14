import type { Card, CardStatus, Source } from './types';

const hasBangla = (s: string) => (s.match(/[\u0980-\u09FF]/g) ?? []).length > s.length * 0.3;
export const slug = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9\u0980-\u09FF]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'doc';

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Cleans text from a file before it is split: removes a byte-order mark and invisible characters, unifies line endings,
 * and tidies blank space. Bangla joiners (U+200C, U+200D) are kept: they change how letters join and are part of the spelling.
 */
export function cleanText(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').normalize('NFC')
    .replace(/[\u200B\u00AD\u2060\uFEFF]/g, '').replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** Turns an HTML page into plain text with Markdown-style headings, so the same chunker serves .html, .md and .txt. Scripts, styles and comments are dropped. */
export function htmlToText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, inner: string) => `\n\n${'#'.repeat(Number(n))} ${inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}\n\n`)
    .replace(/<\/(p|div|section|article|tr|table|ul|ol|blockquote)>/gi, '\n\n').replace(/<(br|hr)\s*\/?>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') { const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' '; }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

export interface Section { heading: string | null; text: string }
/** Splits Markdown-style text at headings (#, ##, ###, ####). Text before the first heading has no heading. Empty sections are dropped. */
export function splitSections(text: string): Section[] {
  const out: Section[] = []; let heading: string | null = null; let buf: string[] = [];
  const flush = () => { const body = buf.join('\n').trim(); if (body) out.push({ heading, text: body }); buf = []; };
  for (const line of text.split('\n')) {
    const m = /^#{1,4}\s+(.+?)\s*#*$/.exec(line);
    if (m) { flush(); heading = m[1].trim(); } else buf.push(line);
  }
  flush();
  return out;
}

/**
 * Splits one section into passages of at most `words` words without cutting through the middle of a paragraph or sentence where it can be avoided:
 * paragraphs are packed together; a paragraph that is too long is packed sentence by sentence (. ! ? ।); a single sentence that is too long falls back to overlapping word windows.
 */
export function chunkSection(text: string, o: { words?: number; overlap?: number } = {}): string[] {
  const max = o.words ?? 120, overlap = Math.min(o.overlap ?? 20, Math.floor(max / 2));
  const units: string[] = [];
  for (const para of text.split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)) {
    if (wordCount(para) <= max) { units.push(para); continue; }
    for (const s of para.split(/(?<=[.!?।])\s+/).filter(Boolean)) {
      if (wordCount(s) <= max) units.push(s); else units.push(...chunkText(s, { words: max, overlap }));
    }
  }
  const out: string[] = []; let cur: string[] = []; let n = 0;
  for (const u of units) {
    const w = wordCount(u);
    if (cur.length && n + w > max) { out.push(cur.join(' ')); cur = []; n = 0; }
    cur.push(u); n += w;
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}

/** Splits a long document into overlapping passages of about `words` words, breaking at paragraph edges where it can. */
export function chunkText(text: string, o: { words?: number; overlap?: number } = {}): string[] {
  const size = o.words ?? 120, overlap = o.overlap ?? 20;
  const words = text.replace(/\r/g, '').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += Math.max(1, size - overlap)) { out.push(words.slice(i, i + size).join(' ')); if (i + size >= words.length) break; }
  return out;
}

export interface DocumentOptions { source: Source; status?: CardStatus; service?: string | null; words?: number }

/**
 * Turns one document into knowledge cards. The first `# heading` is the document title; later headings become the title of the passages under them
 * ("Title: Heading"), so a passage shows where in the document it comes from. This is document structure, not generated context.
 */
export function cardsFromDocument(name: string, rawText: string, o: DocumentOptions): Card[] {
  const text = cleanText(rawText);
  const title = (/^#\s+(.+)$/m.exec(text)?.[1] ?? name).trim();
  const sections = splitSections(text.replace(/^#\s+.+$/m, ''));
  const out: Card[] = [];
  for (const sec of sections) {
    const chunks = chunkSection(sec.text, { words: o.words });
    chunks.forEach((chunk, i) => {
      const n = out.length + 1, bangla = hasBangla(chunk);
      const head = sec.heading ? `${title}: ${sec.heading}` : title;
      const part = sec.heading ? (chunks.length > 1 ? ` (${bangla ? 'অংশ' : 'part'} ${i + 1})` : '') : ` (${bangla ? 'অংশ' : 'part'} ${n})`;
      out.push({
        id: `${slug(name)}-${n}`, service: o.service ?? null, kind: 'ingested' as const,
        title_en: bangla ? '' : `${head}${part}`, title_bn: bangla ? `${head}${part}` : '',
        text_en: bangla ? '' : chunk, text_bn: bangla ? chunk : '', source: o.source, status: o.status ?? 'unconfirmed', tags: [],
      });
    });
  }
  return out;
}
