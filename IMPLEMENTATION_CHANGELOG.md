# IMPLEMENTATION_CHANGELOG.md

Changes made to KagojReady after the audit was approved (2026-12-14). All work was done in a separate working copy rebuilt from the source bundle. The original project was not touched. Finding ids (F-01 to F-13) refer to [PROJECT_AUDIT_REPORT.md](PROJECT_AUDIT_REPORT.md).

Nothing here changes the product's rule: KagojReady is a pre-check, never an approval.

## Stage 1. Safety and correctness (P0/P1)

| Change | Finding | Files |
|---|---|---|
| Number grounding compares whole numbers, handles Bangla digits, strict thousands separators (Western and lakh) and English number words. Numbers in the user's own question no longer ground an answer | F-02 | added `src/assistant/grounding.ts`; changed `src/assistant/answer.ts`; added `tests/grounding.test.ts` |
| Client address is the Nth entry from the end of `X-Forwarded-For` (N = `TRUST_PROXY`), validated as an IP, used in rate limits, lockout and the https check. `TRUST_PROXY` accepts a hop count; `true` means 1 | F-03 | added `src/server/client-ip.ts`; changed `src/server/app.ts`, `src/server/index.ts`; added `tests/client-ip.test.ts` |
| Start-up fails fast with a plain message if the knowledge base, glossary or out-of-scope list is missing, invalid JSON, or has fewer than 10 passages | F-01 | changed `src/kb/load.ts`, `src/plain/glossary.ts`, `src/assistant/scope.ts`, `src/server/index.ts`; added `tests/startup-fail-fast.test.ts` |
| `verify:build` copies `kb/`, checks the start-up log and asks a real question expecting sources | F-01, F-04 | changed `scripts/verify-build.ts` |
| Tracking codes use rejection sampling (no modulo bias) | F-11 | changed `src/reports/service.ts` |
| JSON bodies that are not objects (`null`, arrays, numbers, strings) return 400. Before, `null` left the request hanging | new | changed `src/server/app.ts` |
| An oversized request returns 413 and closes the connection. Before, the next request on that connection could hang | new | changed `src/server/app.ts` |
| Passport-style numbers are redacted in lower case too | new | changed `src/privacy/redact.ts` |

## Stage 2. Data pipeline

| Change | Files |
|---|---|
| Structure-aware ingestion: text cleaning, HTML to text, heading sections, paragraph then sentence (including Bangla `।`) then word-window splitting, section names kept in titles. The original `chunkText` is unchanged | changed `src/kb/ingest.ts` |
| Idempotent, lineage-recording ingest runner with SHA-256, slug-collision detection, per-file error isolation and `--dry-run` | added `src/kb/ingest-run.ts`; changed `scripts/ingest.ts`; added `tests/ingest.test.ts` |
| Knowledge-base audit (errors and warnings) run at start-up and by `npm run kb:check`; new readiness gate "Knowledge base quality" | added `src/kb/audit.ts`, `scripts/kb-check.ts`; changed `src/server/index.ts`, `scripts/readiness.ts`, `package.json` |

## Stage 3. Retrieval, measured

| Change | Files |
|---|---|
| Explicit under-18 statements ("I am 17", "aged 15", "বয়স ১৫", English number words) become the words "minor under 18" so the under-18 passages are found | added `src/rag/age.ts`; changed `src/rag/rewrite.ts` |
| Typo repair for English words requires the same first letter, which stopped "exchange rate" from matching "change" and "date" | `src/rag/rewrite.ts` |
| Synonym groups extended (vocabulary mismatches seen in the new evaluation sets), plus new groups for lost/missing, issue/get/obtain, instead/replace, opening hours, Mohammad/Md name variants | `src/rag/synonyms.ts` |
| Two sealed evaluation sets (fresh A: 32 + 12 out-of-scope, fresh B: 27 + 8) written before tuning; `recall@1` added to the report | added `eval/rag/sealed.ts`; changed `eval/rag/run.ts` |

Measured effect: fresh A recall@3 72% to 94%, fresh B 78% to 93%, no out-of-scope question answered in any set. Set A was used for tuning, so its figure is optimistic. See `TECHNICAL_ARCHITECTURE.md` section 5.

Evaluated and not added: embeddings (model hosts unreachable in the build environment, so no measurement), vector database, reranker, contextual retrieval, graph retrieval.

## Stage 4. Observability, front end, documentation

| Change | Files |
|---|---|
| Model-answer check counters (validated, rejected by reason, model failed, rejection rate) on `/insights.html` | changed `src/insights/metrics.ts`, `src/server/app.ts`, `public/insights.js` |
| Browser requests time out after 90 seconds and show the normal network error | changed `public/app.js`; test in `tests/ui.test.ts` |
| Prompt library generated from the code, with a test that fails if it drifts | added `src/docs/prompt-library.ts`, `scripts/prompt-library.ts`, `PROMPT_LIBRARY.md`, `tests/prompt-library.test.ts` |
| `.env.example` listing every variable the code reads; `.gitignore`; `packs/drafts/.gitkeep` | added |
| Adversarial redaction and security-boundary tests | added `tests/redact-adversarial.test.ts`, `tests/security-boundaries.test.ts` |
| README rewritten; new `TECHNICAL_ARCHITECTURE.md`, `IMPLEMENTATION_CHANGELOG.md`, `TEST_REPORT.md`, updated `PROJECT_AUDIT_REPORT.md` | |

## Stage 5. Independent verification fixes (phase 3)

| Change | Files |
|---|---|
| `.env.example`: empty settings commented out (an empty `AGENCY_TOKEN=` or `INSIGHTS_TOKEN=` switched off the demo consoles; an active `LLM_PROVIDER=gemini` made a keyless start refuse), warning added at the top, 8 optional variables the code reads are now listed | `.env.example` |
| Setup instructions match the new `.env.example` | `README.md`, `docs/LOCAL_SETUP.md` |
| README screenshots section describes the real screenshot set (checked against the contact sheet) | `README.md` |
| Age rule also recognizes "my daughter/son/child ... is 16" (not "3 days", "18", or "30 years old") | `src/rag/age.ts`, `tests/rag.test.ts` |
| Test report rewritten with PASSED / FAILED / NOT EXECUTED / BLOCKED labels | `TEST_REPORT.md` |

## Not done, and why

| Item | Reason |
|---|---|
| Per-user agency accounts, roles, audit log (F-07) | Replaces an authentication model. Needs your decision |
| Database for reports | Not justified at current volume; a decision for you if you need several instances |
| Embeddings and hybrid retrieval | Cannot be measured here. Recommended next if real documents show low recall |
| Persisted metrics (F-08) | Would store usage data; a privacy decision for you |
| Dockerfile, CI workflow, LICENSE (F-09) | Need your choices (platform, licence) |
| Real documents in the knowledge base (F-06), verified rule packs (F-12), human evidence (F-13) | Only you can supply these |
| `/api/chat` filter by service | Not needed by any current lane |
