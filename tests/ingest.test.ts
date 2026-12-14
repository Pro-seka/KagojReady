import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chunkSection, cleanText, htmlToText, splitSections, cardsFromDocument } from '../src/kb/ingest';
import { runIngest, readManifest, sha256 } from '../src/kb/ingest-run';
import { auditKnowledgeBase } from '../src/kb/audit';
import type { Card } from '../src/kb/types';

const src = { label: 'Ward office notice', url: 'https://example.gov.bd/notice', retrieved: '2026-12-01' };
const words = (n: number, w = 'word') => Array.from({ length: n }, (_, i) => `${w}${i}`).join(' ');

describe('cleanText', () => {
  it('removes BOM, zero-width and soft-hyphen characters, unifies line endings and blank space', () => {
    expect(cleanText('﻿Hello​  world\r\nline­ two\r\n\r\n\r\n\r\nend')).toBe('Hello world\nline two\n\nend');
  });
  it('keeps the Bangla joiners that change spelling', () => {
    const s = 'ক্ষ‍মতা র‌ে'; expect(cleanText(s)).toBe(s.normalize('NFC'));
  });
});

describe('htmlToText', () => {
  it('keeps headings and paragraphs, drops scripts, styles, comments and tags, and decodes entities', () => {
    const t = htmlToText('<html><style>p{}</style><script>alert(1)</script><!-- x --><h1>Trade <b>licence</b></h1><p>Fee &amp; renewal &#2441; &lt;3</p><ul><li>One</li><li>Two</li></ul><h2>Where</h2><p>Ward office</p></html>');
    expect(t).toContain('# Trade licence'); expect(t).toContain('## Where'); expect(t).toContain('Fee & renewal'); expect(t).toContain('- One');
    expect(t).not.toMatch(/alert|p\{\}|<\/?[a-z]|x -->/);
  });
  it('does not crash on an invalid numeric entity', () => { expect(htmlToText('<p>a &#99999999999; b</p>')).toContain('a'); });
});

describe('splitSections', () => {
  it('splits at headings and keeps text before the first heading', () => {
    expect(splitSections('Intro text\n\n## Fees\nPay 500 taka.\n\n## Where\nWard office.')).toEqual([
      { heading: null, text: 'Intro text' }, { heading: 'Fees', text: 'Pay 500 taka.' }, { heading: 'Where', text: 'Ward office.' }]);
  });
  it('drops empty sections', () => { expect(splitSections('## A\n\n## B\ntext')).toEqual([{ heading: 'B', text: 'text' }]); });
});

describe('chunkSection', () => {
  it('keeps a short section as one passage', () => { expect(chunkSection('First paragraph.\n\nSecond paragraph.', { words: 50 })).toEqual(['First paragraph. Second paragraph.']); });
  it('packs whole paragraphs and never cuts one in half when it fits', () => {
    const p = (k: string) => words(40, k); const out = chunkSection(`${p('a')}\n\n${p('b')}\n\n${p('c')}`, { words: 100 });
    expect(out).toHaveLength(2); expect(out[0]).toBe(`${p('a')} ${p('b')}`); expect(out[1]).toBe(p('c'));
  });
  it('splits an over-long paragraph at sentence ends, including the Bangla danda', () => {
    const para = `${words(40, 'x')}। ${words(40, 'y')}। ${words(40, 'z')}।`;
    const out = chunkSection(para, { words: 60 }); expect(out).toHaveLength(3); out.forEach((c) => expect(c.endsWith('।')).toBe(true));
  });
  it('falls back to overlapping word windows for one huge sentence, losing no words', () => {
    const out = chunkSection(words(300), { words: 100, overlap: 20 }); expect(out.length).toBeGreaterThan(2);
    expect(new Set(out.join(' ').split(' ')).size).toBe(300); out.forEach((c) => expect(c.split(' ').length).toBeLessThanOrEqual(100));
  });
  it('never returns a passage over the limit', () => {
    const text = Array.from({ length: 12 }, (_, i) => words(35 + i, `p${i}_`)).join('\n\n');
    chunkSection(text, { words: 90 }).forEach((c) => expect(c.split(' ').length).toBeLessThanOrEqual(90));
  });
});

describe('cardsFromDocument', () => {
  const doc = '# Trade licence rules\nGeneral note about the ward.\n\n## Fee\nThe fee is listed on the notice board.\n\n## Renewal\nRenew every year before 30 June.';
  it('titles passages with their section so the reader can see where they come from', () => {
    const c = cardsFromDocument('rules.md', doc, { source: src });
    expect(c.map((x) => x.title_en)).toEqual(['Trade licence rules (part 1)', 'Trade licence rules: Fee', 'Trade licence rules: Renewal']);
    expect(c.map((x) => x.id)).toEqual(['rules-1', 'rules-2', 'rules-3']); expect(c.every((x) => x.source === src && x.status === 'unconfirmed' && x.kind === 'ingested')).toBe(true);
  });
  it('puts Bangla passages in the Bangla fields', () => {
    const c = cardsFromDocument('নোটিশ.md', '# ট্রেড লাইসেন্স\n## ফি\nদোকান খোলার আগে ওয়ার্ড অফিস থেকে ট্রেড লাইসেন্স নিতে হবে।', { source: src });
    expect(c[0].title_bn).toBe('ট্রেড লাইসেন্স: ফি'); expect(c[0].text_en).toBe(''); expect(c[0].text_bn).toContain('ওয়ার্ড');
  });
  it('an empty or whitespace-only document gives no passages', () => { expect(cardsFromDocument('e.txt', ' \n\n ', { source: src })).toEqual([]); });
});

describe('runIngest', () => {
  const dirs: string[] = [];
  afterEach(() => { dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })); });
  const setup = () => { const d = mkdtempSync(join(tmpdir(), 'kr-ing-')); dirs.push(d); return { in: join(d, 'in'), out: join(d, 'out'), manifest: join(d, 'm.json'), d }; };
  const run = (p: ReturnType<typeof setup>, o: Partial<Parameters<typeof runIngest>[0]> = {}) => runIngest({ dir: p.in, outDir: p.out, manifestPath: p.manifest, label: 'L', url: 'https://x.test', status: 'official', service: null, today: '2026-12-01', ...o });
  const files = (p: ReturnType<typeof setup>, f: Record<string, string>) => { require('node:fs').mkdirSync(p.in, { recursive: true }); for (const [k, v] of Object.entries(f)) writeFileSync(join(p.in, k), v); };

  it('writes passages and a lineage record with the file hash, and reads .txt, .md and .html', () => {
    const p = setup(); files(p, { 'a.md': '# A\n## S\nSome text here.', 'b.txt': 'Plain text file with words.', 'c.html': '<h1>C</h1><p>From a web page.</p>', 'skip.pdf': '%PDF' });
    const r = run(p); expect(r.outcomes.map((o) => `${o.file}:${o.result}`)).toEqual(['a.md:added', 'b.txt:added', 'c.html:added']); expect(r.failed).toBe(0);
    const m = readManifest(p.manifest); expect(m.entries.map((e) => e.slug)).toEqual(['a', 'b', 'c']);
    expect(m.entries[0]).toMatchObject({ file: 'a.md', sha256: sha256(readFileSync(join(p.in, 'a.md'))), label: 'L', status: 'official', ingested_at: '2026-12-01' });
    expect(existsSync(join(p.out, 'a.json'))).toBe(true);
  });
  it('is safe to run again: unchanged files are skipped, a changed file is rebuilt, a changed source label rebuilds too', () => {
    const p = setup(); files(p, { 'a.md': '# A\nText one.' }); run(p);
    expect(run(p).outcomes[0].result).toBe('unchanged');
    files(p, { 'a.md': '# A\nText two.' }); expect(run(p).outcomes[0].result).toBe('updated');
    expect(run(p, { label: 'New label' }).outcomes[0].result).toBe('updated');
    expect(readManifest(p.manifest).entries).toHaveLength(1);
  });
  it('one bad file does not stop the others, and the failure says why', () => {
    const p = setup(); files(p, { 'good.md': '# G\nUseful text.', 'empty.txt': '   \n ' });
    const r = run(p); expect(r.failed).toBe(1); expect(r.written).toBe(1);
    expect(r.outcomes.find((o) => o.file === 'empty.txt')).toMatchObject({ result: 'failed', reason: expect.stringMatching(/no readable text/) });
  });
  it('refuses two files that would write to the same output name', () => {
    const p = setup(); files(p, { 'my doc.md': '# One\ntext', 'my-doc.txt': 'other text' });
    const r = run(p); expect(r.outcomes.map((o) => o.result)).toEqual(['added', 'failed']); expect(r.outcomes[1].reason).toMatch(/collides/);
  });
  it('a dry run writes nothing', () => {
    const p = setup(); files(p, { 'a.md': '# A\nText.' }); const r = run(p, { dryRun: true });
    expect(r.outcomes[0].result).toBe('added'); expect(existsSync(p.out)).toBe(false); expect(existsSync(p.manifest)).toBe(false);
  });
});

describe('auditKnowledgeBase', () => {
  const card = (o: Partial<Card> = {}): Card => ({ id: 'c1', service: null, kind: 'guidance', title_en: 'T', title_bn: 'শি', text_en: 'Text', text_bn: 'লেখা', source: { label: 'Official page', url: 'https://x.gov.bd', retrieved: '2026-12-01' }, status: 'official', tags: [], ...o });
  const audit = (cards: Card[], extra = {}) => auditKnowledgeBase(cards, { today: '2026-12-14', ...extra });
  const codes = (r: ReturnType<typeof audit>) => r.findings.map((f) => `${f.level}:${f.code}`).sort();

  it('a clean knowledge base has no findings', () => { expect(audit([card()]).findings).toEqual([]); });
  it('flags an official passage with no source, a bad URL, a bad date and a future date', () => {
    expect(codes(audit([card({ id: 'a', source: null })]))).toEqual(['error:no_source']);
    expect(codes(audit([card({ source: { label: 'x', url: 'ftp://x', retrieved: '2026-12-01' } })]))).toEqual(['error:bad_url']);
    expect(codes(audit([card({ source: { label: 'x', url: 'https://x', retrieved: '2026-02-30' } })]))).toEqual(['error:bad_date']);
    expect(codes(audit([card({ source: { label: 'x', url: 'https://x', retrieved: '2027-01-01' } })]))).toEqual(['error:future_date']);
  });
  it('allows an unconfirmed rule with no source, but not an ingested passage without one', () => {
    expect(audit([card({ status: 'unconfirmed', source: null, kind: 'rule' })]).errors).toBe(0);
    expect(audit([card({ status: 'unconfirmed', source: null, kind: 'ingested' })]).errors).toBe(1);
  });
  it('warns about stale sources once per source, and about one-language curated passages', () => {
    const old = { label: 'Old page', url: 'https://old', retrieved: '2026-01-01' };
    const r = audit([card({ id: 'a', source: old }), card({ id: 'b', source: old, text_bn: '', title_bn: '' })]);
    expect(codes(r)).toEqual(['warn:one_language', 'warn:stale_source']); expect(audit([card({ source: old })], { maxAgeDays: 400 }).warnings).toBe(0);
  });
  it('warns when a source is labelled as a press report but the passage says official', () => {
    expect(codes(audit([card({ source: { label: 'Daily News (press report, not an official page)', url: 'https://n', retrieved: '2026-12-01' } })]))).toEqual(['warn:status_vs_label']);
  });
  it('checks lineage: ingested passages need a manifest entry with the same passage count', () => {
    const ing = (n: number): Card => card({ id: `doc-${n}`, kind: 'ingested', status: 'unconfirmed', title_bn: '', text_bn: '' });
    const entry = { file: 'doc.md', slug: 'doc', sha256: 'x', bytes: 1, passages: 2, label: 'L', url: 'https://x', status: 'unconfirmed' as const, service: null, ingested_at: '2026-12-01', chunker: 'c' };
    expect(codes(audit([ing(1), ing(2)], { manifest: { version: 1, entries: [] } }))).toEqual(['warn:no_lineage']);
    expect(codes(audit([ing(1), ing(2)], { manifest: { version: 1, entries: [entry] } }))).toEqual([]);
    expect(codes(audit([ing(1)], { manifest: { version: 1, entries: [entry] } }))).toEqual(['warn:lineage_mismatch']);
    expect(codes(audit([], { manifest: { version: 1, entries: [entry] } }))).toEqual(['warn:manifest_orphan']);
  });
  it('the real knowledge base passes with no errors and no warnings', async () => {
    const { readdirSync } = await import('node:fs'); const { parsePack } = await import('../src/pack/load'); const { buildKb } = await import('../src/kb/load');
    const packs = readdirSync('packs').filter((f) => f.endsWith('.json')).map((f) => parsePack(JSON.parse(readFileSync(`packs/${f}`, 'utf8'))));
    const r = auditKnowledgeBase(buildKb(packs), { today: '2026-12-14', manifest: readManifest() }); expect(r.errors).toBe(0);
    expect(r.warnings).toBe(0);
  });
});
