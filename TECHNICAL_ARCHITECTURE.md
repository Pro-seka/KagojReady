# TECHNICAL_ARCHITECTURE.md

How KagojReady is built, as implemented after the improvement phase. The shorter, older overview is [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Where the two differ, this file describes the current code.

KagojReady is a **pre-check, never an approval**. Nothing described here decides eligibility or submits anything to a government system.

## 1. Design rules

1. **AI reads, rules decide.** A model may read a photo, phrase an answer or suggest a category. Deterministic code checks every output, and only rules produce a document verdict.
2. **Abstain by design.** If retrieval does not match enough of the question, or the answer checker rejects a model answer, the user gets the source sentences or an honest "not found".
3. **Minimum data.** Chat, photos, plain-language text and form entries are never stored. Only opt-in civic reports are.
4. **AI is optional.** Every lane has a working path without a model.
5. **No invented authority.** Every passage carries a source, a date and a status (`official`, `reported`, `draft`).

## 2. Components

| Component | Files | Responsibility |
|---|---|---|
| HTTP server | `src/server/app.ts`, `index.ts`, `demo.ts`, `client-ip.ts` | Routing, JSON body limits, security headers, rate limits, token checks, client address resolution, start-up checks |
| Answer pipeline | `src/assistant/answer.ts`, `grounding.ts`, `scope.ts` | Redaction, out-of-scope check, retrieval, model call, answer validation, fallback |
| Retrieval | `src/rag/*` | Tokenizer, stemmer, BM25, synonyms, romanized-Bangla lexicon, typo repair, under-18 statement rewrite |
| Knowledge base | `src/kb/load.ts`, `ingest.ts`, `ingest-run.ts`, `audit.ts`; `kb/*.json` | Load, derive, split, ingest, audit |
| Rules engine | `src/rules/engine.ts`, `src/pack/*`, `packs/*.json` | Deterministic document checks, draft/verified state machine |
| Photo reader | `src/extract/*` | Vision model providers (Gemini, Anthropic, OpenAI-compatible), strict schema, image handling |
| Plain language | `src/plain/*` | Difficulty, deadlines, amounts, glossary, grounded rewrite |
| Reports | `src/reports/*` | Categories, routing, duplicate detection, tickets, photos, tracking codes, CSV |
| Privacy | `src/privacy/redact.ts` | Hides phone, NID-length, passport-style and e-mail strings before model calls |
| Metrics | `src/insights/metrics.ts` | In-memory anonymous counters |
| Readiness | `src/evidence/*`, `scripts/readiness.ts` | Gates that keep the project honest about what is unverified |
| Prompt library | `src/docs/prompt-library.ts` | Generates `PROMPT_LIBRARY.md` from the prompts in code |

## 3. Request path for a question

1. `POST /api/chat` with `{message (max 600 characters), lang}`. Rate limits apply per resolved client address.
2. Personal numbers are replaced by placeholders (`src/privacy/redact.ts`).
3. If the question names a service listed in `kb/out-of-scope.json`, return "not covered yet" and count only the service id.
4. `rewriteQuery` normalizes digits, repairs typos (edit distance, same first letter), reads romanized Bangla, and turns an explicit under-18 statement into the words "minor under 18".
5. BM25 retrieval with synonym groups, title weighted double. A question must match at least half of its distinct terms (`minCoverage` 0.5), otherwise abstain.
6. Up to 4 passages are returned, each with source, date and status.
7. If a model is configured it answers from the numbered passages. `validateAnswer` accepts the answer only if (a) it contains a valid passage citation and (b) every number in it appears as a whole number in the cited passages (`src/assistant/grounding.ts`). Numbers from the user's question do not count as evidence. A rejection or a model failure falls back to showing the source sentences. The outcome is counted (validated, rejected, model failed) without any text.
8. Response: `{answer, mode, steps, passages}`.

### Number grounding

`numberTokens` reads digits in Bangla or English, removes thousands separators only when the grouping is strictly valid (Western `1,234,567` or lakh `1,23,456`), and canonicalizes leading and trailing zeros. `ungroundedNumbers` returns numbers present in the answer but not in the evidence, also catching English number words from "two" to "crore". Whole-number comparison replaces the earlier substring check, so "2 days" is no longer grounded by "21 days", and "3,450" grounds "3450". Bangla number words and the word "one" are not checked (documented limit).

## 4. Knowledge base lifecycle

```mermaid
flowchart LR
  A["Source files (.txt .md .html)"] --> B["cleanText / htmlToText"]
  B --> C["splitSections (headings)"]
  C --> D["chunkSection (paragraph, sentence incl. ।, word window)"]
  D --> E["cards in kb/ingested/slug.json"]
  A --> F["SHA-256, label, url, status, chunker version"]
  F --> G["kb/ingest-manifest.json"]
  E --> H["buildKb: curated + pack-derived + ingested"]
  H --> I["auditKnowledgeBase (start-up and npm run kb:check)"]
  I --> J["BM25 index"]
```

- `runIngest` is idempotent. A file is skipped when its hash, label, url, status, service and `CHUNKER_VERSION` (`structure-aware-1`) all match the manifest. Slug collisions are detected. One failing file does not stop the others. `--dry-run` reports without writing.
- The audit has **errors** (no title, no text, official or ingested passage without a source, malformed or future date) that stop server start, and **warnings** (status disagrees with label, curated passage in one language only, source older than 180 days, ingested file without lineage, manifest entry without file) that are logged.
- The server refuses to start when the knowledge base is missing, unreadable, invalid JSON, or has fewer than 10 passages (`MIN_KB_PASSAGES`).

## 5. Retrieval details

- **Index:** BM25 inverted index (`src/rag/bm25.ts`), built at start. Synonyms expand the query only, not the documents.
- **Normalization:** Bangla and English tokenization, light stemming, stop words, Bangla digits to Latin.
- **Typo repair:** optimal string alignment distance; an English correction must share the first letter (this blocked "exchange" becoming "change" and "rate" becoming "date").
- **Why no embeddings or vector database:** the knowledge base has about 30 passages, so a vector index would add a dependency and an operations burden without measured benefit; the model files could not be downloaded in the build environment, so no fair measurement was possible. The recommended next step, if a larger corpus shows low recall, is local multilingual embeddings in a plain file fused with BM25 (see README, Future improvements).
- **Why no reranker, contextual retrieval or graph retrieval:** no evidence that top-4 BM25 ordering limits answer quality (recall@3 is 93% to 100% on every set). Each would need a model call per passage or per query and could not be evaluated offline.

### Evaluation sets (`npm run eval:rag`)

| Set | Questions (+ out-of-scope) | recall@1 | recall@3 | Notes |
|---|---|---|---|---|
| development | 23 + 8 | 100% | 100% | Used while building the retriever; optimistic |
| dev 2 | 22 + 7 | 82% | 100% | |
| held-out | 22 + 8 | 77% | 95% | |
| fresh A | 32 + 12 | 91% | 94% | Tuned against its misses after a first run of 72% recall@3 |
| fresh B | 27 + 8 | 67% | 93% | Written before tuning (first run 78% recall@3); one tuning round used set A only |

Zero out-of-scope questions were answered on every set. All sets are small and written by the project team.

## 6. Security architecture

| Concern | Control | Test |
|---|---|---|
| Rate-limit evasion | Client address = the Nth entry from the end of `X-Forwarded-For` where N = `TRUST_PROXY` hops; invalid values fall back to the socket address | `tests/client-ip.test.ts`, `tests/security-boundaries.test.ts` |
| Token guessing | Constant-time compare, per-address lockout | existing and new boundary tests |
| Malformed bodies | Non-object JSON gets 400; oversized body gets 413 and closes the connection | `tests/chat-server.test.ts` |
| Path traversal, CSP, headers | Unchanged from the original, covered by existing tests and e2e | |
| PII to a model | Redaction before every call; passport pattern now case-insensitive | `tests/redact-adversarial.test.ts` |
| Tracking-code guessing | 30-symbol alphabet, rejection sampling (no modulo bias), rate-limited endpoint | `tests/reports.test.ts` |
| Misconfiguration | Fail-fast start-up with plain messages | `tests/startup-fail-fast.test.ts` |
| CSV injection | Formula characters neutralized (existing) | |

Known limits: one shared token per console (no per-user accounts, roles or audit log); names, addresses and dates of birth are not detected by the redactor; the answer checker trusts the passages it is given.

## 7. Observability

Anonymous in-memory counters: lane usage, outcomes, unanswered service ids, and the new model-answer check (`modelCalls`, `validated`, `modelFailed`, `rejected`, `rejectionRate`, `rejectedBy`). They show on `/insights.html` behind `INSIGHTS_TOKEN`. They reset on restart, and no text or identifier is recorded. Tokens and cost are not measured.

## 8. Front end

Plain JavaScript and CSS, no build step. Strict CSP, no storage, self-hosted fonts. `api()` now aborts after 90 seconds and shows the normal network error message instead of leaving the screen waiting. Accessibility is checked with axe-core in the e2e suite.

## 9. Agents and automation

There are no autonomous agents. Each lane is a fixed pipeline. Models never call tools, take actions, or see more than the one request's data. No agent framework or workflow engine was added: none is needed, and nothing here should be allowed to take consequential government actions. A scheduled job is only recommended for `npm run kb:check`.

## 10. Persistence

| Data | Persistence |
|---|---|
| Knowledge, glossary, routing, rule packs, ingest manifest | Files in the repository |
| Reports | `tickets.jsonl` and photo files under `REPORTS_DIR` (single instance) |
| Everything else | None |

No database was introduced: the volumes and the single-instance deployment do not call for one. A move to a database is the right step only if reports must be served by more than one instance, which is a major change requiring your decision.
