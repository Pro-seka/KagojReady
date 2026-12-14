// Adds documents to the knowledge base.
// Usage: npm run ingest -- <folder with .txt/.md/.html files> --label "Source name" --url https://... [--status official] [--service pack-id] [--dry-run]
import { runIngest } from '../src/kb/ingest-run';
import type { CardStatus } from '../src/kb/types';

const a = process.argv.slice(2); const dir = a.find((x) => !x.startsWith('--'));
const opt = (n: string) => (a.includes(`--${n}`) ? a[a.indexOf(`--${n}`) + 1] : undefined);
if (!dir || !opt('label') || !opt('url')) { console.error('Usage: npm run ingest -- <folder> --label "Source name" --url https://source [--status official|operator_reported|unconfirmed] [--service pack-id] [--dry-run]'); process.exit(2); }
const status = (opt('status') ?? 'unconfirmed') as CardStatus;
if (!['official', 'operator_reported', 'unconfirmed'].includes(status)) { console.error('--status must be official, operator_reported or unconfirmed'); process.exit(2); }
if (!/^https?:\/\//.test(opt('url')!)) { console.error('--url must start with http:// or https://'); process.exit(2); }

const dryRun = a.includes('--dry-run');
const r = runIngest({ dir, label: opt('label')!, url: opt('url')!, status, service: opt('service') ?? null, dryRun });
for (const o of r.outcomes) console.log(`${o.result.padEnd(9)} ${o.file}${o.result === 'failed' ? `: ${o.reason}` : ` (${o.passages} passages)`}`);
console.log(`${dryRun ? 'Dry run, nothing written. Would write' : 'Wrote'} ${r.passages} passages from ${r.written} file(s); ${r.outcomes.filter((x) => x.result === 'unchanged').length} unchanged; ${r.failed} failed.`);
if (!dryRun && r.written) console.log('Restart the server to use them. Lineage is recorded in kb/ingest-manifest.json.');
process.exit(r.failed ? 1 : 0);
