import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardsFromDocument, htmlToText, slug } from './ingest';
import type { CardStatus } from './types';

/** Bump when the way documents are cleaned or split changes, so old passages are rebuilt the next time `npm run ingest` runs. */
export const CHUNKER_VERSION = 'structure-aware-1';
export const MANIFEST_PATH = 'kb/ingest-manifest.json';

/** One line of lineage: which file produced which passages, from where, and when. */
export interface ManifestEntry {
  file: string; slug: string; sha256: string; bytes: number; passages: number;
  label: string; url: string; status: CardStatus; service: string | null; ingested_at: string; chunker: string;
}
export interface Manifest { version: 1; entries: ManifestEntry[] }

export const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export function readManifest(path = MANIFEST_PATH): Manifest {
  if (!existsSync(path)) return { version: 1, entries: [] };
  const m = JSON.parse(readFileSync(path, 'utf8')) as Manifest;
  if (m.version !== 1 || !Array.isArray(m.entries)) throw new Error(`${path} is not a version 1 ingest manifest`);
  return m;
}
export function writeManifest(m: Manifest, path = MANIFEST_PATH) {
  const sorted = { ...m, entries: [...m.entries].sort((a, b) => a.slug.localeCompare(b.slug)) };
  mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, JSON.stringify(sorted, null, 1) + '\n');
}

export interface IngestOptions {
  dir: string; label: string; url: string; status: CardStatus; service: string | null;
  outDir?: string; manifestPath?: string; today?: string; dryRun?: boolean;
}
export type FileOutcome = { file: string; result: 'added' | 'updated' | 'unchanged' | 'failed'; passages: number; reason?: string };
export interface IngestResult { outcomes: FileOutcome[]; failed: number; written: number; passages: number }

const READABLE = /\.(txt|md|html?)$/i;

/**
 * Ingests every .txt, .md and .html file in a folder. Safe to run again: a file whose content and source details have not changed is skipped,
 * a changed file is rebuilt, and one bad file never stops the others. Every file written is recorded in the manifest with its SHA-256.
 */
export function runIngest(o: IngestOptions): IngestResult {
  const outDir = o.outDir ?? 'kb/ingested', manifestPath = o.manifestPath ?? MANIFEST_PATH;
  const today = o.today ?? new Date().toISOString().slice(0, 10);
  const manifest = readManifest(manifestPath);
  const outcomes: FileOutcome[] = []; const seenSlugs = new Map<string, string>();
  if (!o.dryRun) mkdirSync(outDir, { recursive: true });
  for (const file of readdirSync(o.dir).filter((f) => READABLE.test(f)).sort()) {
    const fail = (reason: string) => outcomes.push({ file, result: 'failed', passages: 0, reason });
    try {
      const s = slug(file);
      const clash = seenSlugs.get(s) ?? manifest.entries.find((e) => e.slug === s && e.file !== file)?.file;
      if (clash) { fail(`its output name "${s}" collides with "${clash}"; rename one of the files`); continue; }
      seenSlugs.set(s, file);
      const buf = readFileSync(join(o.dir, file)); const hash = sha256(buf);
      const prev = manifest.entries.find((e) => e.slug === s);
      const same = prev && prev.sha256 === hash && prev.label === o.label && prev.url === o.url && prev.status === o.status && prev.service === o.service && prev.chunker === CHUNKER_VERSION && existsSync(join(outDir, `${s}.json`));
      if (same) { outcomes.push({ file, result: 'unchanged', passages: prev.passages }); continue; }
      const raw = buf.toString('utf8'); const text = /\.html?$/i.test(file) ? htmlToText(raw) : raw;
      const cards = cardsFromDocument(file, text, { source: { label: o.label, url: o.url, retrieved: today }, status: o.status, service: o.service });
      if (!cards.length) { fail('no readable text found (is it empty, scanned images, or a PDF saved with a .txt name?)'); continue; }
      if (!o.dryRun) {
        writeFileSync(join(outDir, `${s}.json`), JSON.stringify(cards, null, 1));
        const entry: ManifestEntry = { file, slug: s, sha256: hash, bytes: buf.length, passages: cards.length, label: o.label, url: o.url, status: o.status, service: o.service, ingested_at: today, chunker: CHUNKER_VERSION };
        manifest.entries = [...manifest.entries.filter((e) => e.slug !== s), entry];
      }
      outcomes.push({ file, result: prev ? 'updated' : 'added', passages: cards.length });
    } catch (e) { fail((e as Error).message); }
  }
  if (!o.dryRun && outcomes.some((x) => x.result === 'added' || x.result === 'updated')) writeManifest(manifest, manifestPath);
  const written = outcomes.filter((x) => x.result === 'added' || x.result === 'updated');
  return { outcomes, failed: outcomes.filter((x) => x.result === 'failed').length, written: written.length, passages: written.reduce((n, x) => n + x.passages, 0) };
}
