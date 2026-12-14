// Checks the knowledge base for missing sources, bad dates, stale sources, one-language passages and missing lineage.
// Usage: npm run kb:check [-- --max-age-days 180] [--strict]    (exit 1 on errors; with --strict, also on warnings)
// Suitable for a scheduled job (cron, CI): run it weekly and alert when it exits non-zero.
import { readdirSync, readFileSync } from 'node:fs';
import { auditKnowledgeBase } from '../src/kb/audit';
import { readManifest } from '../src/kb/ingest-run';
import { buildKb } from '../src/kb/load';
import { parsePack } from '../src/pack/load';

const a = process.argv.slice(2);
const opt = (n: string) => (a.includes(`--${n}`) ? a[a.indexOf(`--${n}`) + 1] : undefined);
const maxAgeDays = opt('max-age-days') ? Number(opt('max-age-days')) : 180;
if (!Number.isFinite(maxAgeDays) || maxAgeDays < 1) { console.error('--max-age-days must be a positive number'); process.exit(2); }
const packs = readdirSync('packs').filter((f) => f.endsWith('.json')).map((f) => parsePack(JSON.parse(readFileSync(`packs/${f}`, 'utf8'))));
const r = auditKnowledgeBase(buildKb(packs), { today: new Date().toISOString().slice(0, 10), maxAgeDays, manifest: readManifest() });
console.log(`Knowledge base: ${r.stats.cards} passages, ${r.stats.sources} sources, oldest retrieved ${r.stats.oldestRetrieved ?? 'n/a'}, ${r.stats.bilingualCurated}/${r.stats.curated} curated passages in both languages`);
console.log(`By status: ${Object.entries(r.stats.byStatus).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const f of r.findings) console.log(`${f.level === 'error' ? 'ERROR' : 'warn '} [${f.code}]${f.card ? ` ${f.card}:` : ''} ${f.message}`);
console.log(`${r.errors} error(s), ${r.warnings} warning(s)`);
process.exit(r.errors || (a.includes('--strict') && r.warnings) ? 1 : 0);
