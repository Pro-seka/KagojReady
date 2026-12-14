import type { Card } from './types';
import type { Manifest } from './ingest-run';

export interface AuditFinding { level: 'error' | 'warn'; code: string; message: string; card?: string }
export interface AuditResult {
  findings: AuditFinding[];
  errors: number; warnings: number;
  stats: { cards: number; byStatus: Record<string, number>; byKind: Record<string, number>; sources: number; oldestRetrieved: string | null; bilingualCurated: number; curated: number };
}
export interface AuditOptions { today: string; maxAgeDays?: number; manifest?: Manifest }

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => ISO.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const days = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
const ingestedSlug = (id: string) => id.replace(/-\d+$/, '');

/**
 * Checks the knowledge base for the problems that make an answer untrustworthy: a passage with no source, a source with no valid date,
 * a source nobody has looked at for months, a passage in only one language, or ingested text with no lineage record.
 * Errors mean something is wrong now. Warnings mean it needs a person's attention.
 */
export function auditKnowledgeBase(cards: Card[], o: AuditOptions): AuditResult {
  const maxAge = o.maxAgeDays ?? 180;
  const findings: AuditFinding[] = [];
  const add = (level: AuditFinding['level'], code: string, message: string, card?: string) => findings.push({ level, code, message, card });
  const sources = new Map<string, { label: string; retrieved: string }>();
  const byStatus: Record<string, number> = {}, byKind: Record<string, number> = {};
  let curated = 0, bilingualCurated = 0;

  for (const c of cards) {
    byStatus[c.status] = (byStatus[c.status] ?? 0) + 1; byKind[c.kind] = (byKind[c.kind] ?? 0) + 1;
    if (!(c.title_en || c.title_bn)) add('error', 'no_title', 'has no title', c.id);
    if (!(c.text_en.trim() || c.text_bn.trim())) add('error', 'no_text', 'has no text', c.id);
    // "unconfirmed" and "operator reported" rules may have no document behind them (the screen says so); a claim of "official", and every ingested passage, must name its source.
    if ((c.status === 'official' || c.kind === 'ingested') && !c.source) add('error', 'no_source', `status "${c.status}" needs a source`, c.id);
    if (c.source) {
      if (!/^https?:\/\//.test(c.source.url)) add('error', 'bad_url', `source URL "${c.source.url}" is not http(s)`, c.id);
      if (!validDate(c.source.retrieved)) add('error', 'bad_date', `source retrieved date "${c.source.retrieved}" is not YYYY-MM-DD`, c.id);
      else if (c.source.retrieved > o.today) add('error', 'future_date', `source retrieved date ${c.source.retrieved} is in the future`, c.id);
      else sources.set(c.source.url, { label: c.source.label, retrieved: c.source.retrieved });
      if (c.status === 'official' && /press report|not an official/i.test(c.source.label)) add('warn', 'status_vs_label', 'marked official but the source label says it is a press report', c.id);
    }
    if (c.kind !== 'ingested') {
      curated++;
      const both = !!(c.title_en && c.title_bn && c.text_en.trim() && c.text_bn.trim());
      if (both) bilingualCurated++; else add('warn', 'one_language', 'is missing its English or Bangla version', c.id);
    }
  }
  for (const [url, s] of sources) {
    if (!validDate(s.retrieved)) continue;
    const age = days(s.retrieved, o.today);
    if (age > maxAge) add('warn', 'stale_source', `source last retrieved ${s.retrieved} (${age} days ago, limit ${maxAge}): ${s.label} <${url}>`);
  }
  if (o.manifest) {
    const known = new Map(o.manifest.entries.map((e) => [e.slug, e]));
    const counts = new Map<string, number>();
    for (const c of cards) if (c.kind === 'ingested') counts.set(ingestedSlug(c.id), (counts.get(ingestedSlug(c.id)) ?? 0) + 1);
    for (const [slug, n] of counts) {
      const e = known.get(slug);
      if (!e) add('warn', 'no_lineage', `${n} ingested passage(s) from "${slug}" have no entry in the ingest manifest`);
      else if (e.passages !== n) add('warn', 'lineage_mismatch', `manifest says "${slug}" produced ${e.passages} passages but ${n} are loaded (edited by hand, or ingested again without restarting)`);
    }
    for (const [slug] of known) if (!counts.has(slug)) add('warn', 'manifest_orphan', `the manifest lists "${slug}" but no passages from it are loaded`);
  }
  const retrieved = [...sources.values()].map((s) => s.retrieved).filter(validDate).sort();
  return {
    findings, errors: findings.filter((f) => f.level === 'error').length, warnings: findings.filter((f) => f.level === 'warn').length,
    stats: { cards: cards.length, byStatus, byKind, sources: sources.size, oldestRetrieved: retrieved[0] ?? null, bilingualCurated, curated },
  };
}
