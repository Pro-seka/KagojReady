# PROJECT_AUDIT_REPORT.md

**Project:** KagojReady (কাগজ রেডি). The name stays. "Citizen First" is the challenge brief, not a rename.
**Phase:** audit (sections 0 to 6, written before any change) followed by a post-implementation status (section 7). Sections 0 to 6 are kept as written.
**Audit date:** 2026-12-14
**Input:** `KagojReady_Source_Code_Bundle.txt` (147 text files) and `KagojReady_Contact_Sheet.png` (27 screenshots).

## 0. How far this audit went

| Activity | Result |
|---|---|
| Bundle split back into a tree | 147 of 147 files recovered |
| Files read | Every text file category: README and docs, `package.json`, lockfile, all of `src/`, `public/`, `kb/`, `packs/`, `scripts/`, `eval/`, `e2e/`, `tests/`, `tools/`, `testdata/*.json`, `evidence/` |
| `npm ci` (Node 22.23.5) | Installed 103 packages |
| `tsc --noEmit` | **Passed, no errors** |
| `vitest run` | 29 files: **360 passed, 8 failed** (2 files failed to load) |
| `npm run eval:rag` | Reproduced the README's three recall figures (100% / 95% / 91%) |
| `npm run eval:noisy` | 20 questions, recall@3 100%, 0 out-of-scope wrongly answered |
| `npm run readiness` | 7 of 21 gates pass. **NO-GO**, 14 gates open. The project says so itself. |
| `npm run verify:build` | PASS (but see finding F-01: it does not test the knowledge base) |
| `npm run e2e` (real Chromium 153) | 26 of 28 checks passed; one failure is the omitted `big-exif.jpg`, and I did not trace the second |
| Contact sheet PNG | Not re-inspected in this pass. UI findings come from code and the e2e run, not from the screenshots. |

### The 8 test failures are not bugs in your code
All of them trace to files the bundle leaves out. I confirmed this by adding stand-ins in a scratch copy (never in your project): the two `ops` and `server` tests then passed (26 of 26).

| Failing test | Cause |
|---|---|
| `tests/extract-eval.test.ts` (5 tests), `tests/gemini.test.ts`, `tests/check-llm.test.ts` | Read `testdata/specimens/**/*.jpg`, which the bundle omits |
| `tests/reports.test.ts` "real EXIF test photo" | Needs `testdata/e2e/big-exif.jpg` (omitted) |
| `tests/server.test.ts` "serves the app shell and assets" | Needs `public/fonts/hind-siliguri-bengali-400-normal.woff2` (omitted) |
| `tests/ops.test.ts` "drafts in packs/drafts" | Needs the empty directory `packs/drafts/` (empty directories are not bundled) |

**Not verified by me:** the README claims "391 tests pass" and "91 e2e checks". I could run 368 unit tests (the 2 unloadable files hide the rest) and 28 e2e checks. I can only reproduce those numbers on your full ZIP. Please run `npm test` and `npm run e2e` there.

**Not verified at all:** anything that needs a live model key (Gemini, Anthropic, local) or a deployed host. The live extraction eval has never been run (readiness says so).

## 1. Concise project summary

KagojReady is a Bangla and English assistant that helps a citizen get a government document right before going to the office. It is a pre-check, never an approval. It has five lanes: Ask, Check documents, Fill a form, Plain language, Report a problem.

It is a small, unusually disciplined codebase: Node 20+ TypeScript, a raw `node:http` server, one runtime dependency (`zod`), a plain-JS frontend with a strict CSP, no cookies and no browser storage. Its design rule is "AI reads, rules decide": a model may read a photo or phrase an answer, but deterministic code verifies every output and a person-facing verdict comes only from rules.

It already contains what most entries in this challenge only claim: refusal when evidence is thin, number grounding on model answers, PII redaction before any model call, a rules engine with a draft/verified state machine that cannot be bypassed, and a readiness gate script that reports NO-GO honestly.

## 2. Most important findings

Priority scale: P0 critical, P1 high, P2 medium, P3 low. No P0 was found in the code I could run.

| ID | Pri | Finding | Evidence |
|---|---|---|---|
| F-01 | P1 | **A production build can silently run with no knowledge base.** `verify-build` copies only `dist, packs, public, package.json, package-lock.json`, never `kb/`. The loaders skip a missing `kb/` instead of failing. `verify:build` still prints PASS. A deploy that forgets `kb/` would answer every question with a refusal, or with an empty glossary, and nobody would be told. | `scripts/verify-build.ts:12`; `src/kb/load.ts:40,46`; `src/plain/glossary.ts:9`; `src/assistant/scope.ts:8` |
| F-02 | P1 | **Number grounding uses substring matching.** I ran it: a model answer "It takes 2 working days" passes when the source says "21 working days", because `"21".includes("2")`. The reverse also happens: "345 taka" is rejected when the source says "3,450" (comma formatting). A wrong fee or deadline can slip through, which is the main harm this product exists to prevent. | `src/assistant/answer.ts:64` (probe run in a scratch directory) |
| F-03 | P1 | **Rate limits and the agency lockout can be bypassed behind a proxy.** With `trustProxy` on, the code uses the first `X-Forwarded-For` entry, which the client controls. The logic is duplicated in two places. | `src/server/app.ts:83` and `:113` |
| F-04 | P1 | **Production build check does not cover what ships.** Same root as F-01: the check proves the server boots, not that it answers from real content. | `scripts/verify-build.ts` |
| F-05 | P2 | **Retrieval is lexical only.** BM25 plus a hand-written synonym list. No embeddings, no reranker, no semantic chunking. Recall is 91% on the held-out set the team wrote itself. The README is honest about this. It is a real limit for "RAG over thousands of pages of bylaws". | `src/rag/*`, `eval/rag/*` |
| F-06 | P2 | **The knowledge base is small.** 17 curated cards and 7 sources, plus pack-derived cards. The "thousands of pages" claim rests on a synthetic 30,000-passage scale test, not on real bylaws. | `kb/cards.json`; `tests/` scale test |
| F-07 | P2 | **Single shared bearer tokens** for agency and insights consoles. No per-user identity, roles or audit trail. The lockout is per IP (see F-03). | `src/server/app.ts` |
| F-08 | P2 | **Observability is in-memory counters only.** Lost on restart. No persisted logs, traces or dashboards. Deliberate for privacy, but weak for the "analytics / observability" criteria. | `src/insights/metrics.ts` |
| F-09 | P2 | **No CI, Dockerfile, LICENSE, lint script** in the bundle. `.env.example` and `.gitignore` are referenced by the docs but not in the bundle. | `package.json` scripts; `README.md:31` |
| F-10 | P2 | **Node version statement is incomplete.** README and `engines` say Node 20+. The dev toolchain (vitest, jsdom, `@sparticuz/chromium`) needs roughly Node 22.22 or newer (jsdom ^22.22.2 or 24.15+, chromium ^22.17 or 24+). Runtime-only needs less. | `package-lock.json` engines |
| F-11 | P3 | Tracking-code generator has a small modulo bias (`byte % ALPHABET.length`). Entropy is still huge and the track endpoint is rate limited. | `src/reports/service.ts:15` |
| F-12 | P2 | **The packs, report routing and glossary are unverified drafts.** The software enforces this correctly and refuses them in production. It is a human gap, not a code gap. | `npm run readiness`; `packs/*.json` |
| F-13 | P2 | **Human evidence is empty:** 0 interviews, 0 user tests, no NRB participant, no real-phone test, no deployment smoke test, no live extraction eval. | `evidence/*`; readiness output |

## 3. Architecture as built

```
Browser (plain JS, strict CSP, no storage)
   |  lanes: coach / plain / report
   v
node:http server (src/server/app.ts)  -- limiters, security headers, agency/insights token auth
   |-- Ask: question -> rewrite/typo/Banglish -> BM25 + synonyms -> coverage gate
   |        -> (optional LLM answer, validated) or extractive answer, with citations
   |-- Check: photo -> PII-safe vision LLM extract -> normalise -> rules engine -> verdict
   |-- Fill: client-side coach with shared validators (public/lib/validate.mjs)
   |-- Plain: sentence split, fact extraction, glossary, readability, optional grounded rewrite
   |-- Report: photo -> category (confidence >= 0.6) -> BD bbox + coordinate rounding
   |           -> duplicate detection -> routing table -> tracking code -> JSONL ticket store
   v
LLM providers: Gemini | Anthropic | OpenAI-compatible (Ollama, vLLM, sovereign gateway)
Storage: kb/*.json, packs/*.json, JSONL tickets + photo folder (single instance)
```

Strengths worth protecting (changes must not weaken them): abstention, deterministic verdicts, the VERIFIED gate, minimum data, the AI-optional degraded path, the one-dependency footprint.

## 4. Detailed findings by area

### 4.1 RAG
| Aspect | Present? | Evidence |
|---|---|---|
| Ingestion | Yes, text/JSON into 120-word overlapping chunks | `src/kb/ingest.ts`, `scripts/ingest.ts` |
| Chunking | Fixed-size only. No semantic, variable or contextual chunking | `src/kb/ingest.ts` |
| Embeddings / vector search | **No** | no dependency, no code |
| Hybrid search | No (lexical only, with synonyms and fuzzy repair) | `src/rag/bm25.ts`, `synonyms.ts`, `fuzzy.ts` |
| Reranking | No | n/a |
| Citations | **Yes**, required and validated | `src/assistant/answer.ts` |
| Abstention | **Yes**, coverage gate and out-of-scope list | `src/rag/*`, `kb/out-of-scope.json` |
| Evaluation | Yes, three small sets plus noisy set, reproduced | `eval/rag/*` |
| Banglish and Bangla handling | Yes, a real strength | `src/rag/banglish.ts`, `tokenize.ts` |

### 4.2 LLM layer
Three providers, one interface, key never sent to the browser. Missing: model routing by task, fallback chain between providers, prompt caching, token accounting, structured output via provider-native schemas (the code parses JSON and validates with zod instead, which works). `gemini-flash-latest` as default is flagged as a guess in the docs and should be pinned. No fine-tuning, agents, MCP or n8n, and none are needed for the project's goals.

### 4.3 Data engineering
Files on disk (JSON, JSONL), versioned by git. No scheduler, no scraper, no lineage store. The `ingest` script is manual. For this scale a lakehouse, graph or vector database would be over-engineering. Lightweight additions that do help are listed in the plan (source manifest with hashes and retrieval dates, a freshness check).

### 4.4 Security and privacy
Good: CSP, no cookies, rate limits, body size limits, JPEG metadata stripping, CSV formula neutralisation, redaction before model calls (email, BD phone, NID-length and passport-style numbers, long digit runs), photo purge schedule, production refuses draft packs.
Weak: F-02, F-03, F-07. Redaction does not cover names or addresses (the design relies on the vision model never being sent the extracted text, which I did not trace end to end in a live run). No prompt-injection test set for text inside uploaded photos or ingested documents.

### 4.5 Accessibility and UX
The e2e suite ran an axe-core check (WCAG A/AA with real layout and contrast) on the answer screen and it passed. Bangla and English, self-hosted font, browser text-to-speech (voice availability depends on the device). The form coach is typed or voice-dictated through the browser, validated client-side. Not verified: screen-reader behaviour on a real device, slow-network behaviour.

## 5. Risks and limitations of this audit
- I could not run anything that needs a live API key or a deployed host.
- I did not see the binaries. Font and specimen behaviour was tested only with stand-ins in a scratch copy.
- I have not read the contact-sheet screenshots against the code in this pass.
- Test-count claims (391 unit, 91 e2e) are not confirmed.
- The tree I audited is a reconstruction from text. Your ZIP is the source of truth.

## 6. Changes that need your extra approval
These touch behaviour users or evaluators will notice, or add moving parts:
1. Any embedding model or vector store (new dependency, new data flow, possible new provider call).
2. Changing the number-grounding rule (F-02): it will refuse some answers that pass today.
3. Changing how the client IP is read (F-03): the correct setting depends on your host's proxy.
4. Adding a per-user login or roles for the agency console.
5. Any rename. None is proposed.
6. Adding `LICENSE`, `Dockerfile` or CI: you choose the licence and the host.


## 7. Post-implementation status (added after the approved improvements)

Details of every change are in [IMPLEMENTATION_CHANGELOG.md](IMPLEMENTATION_CHANGELOG.md); executed results are in [TEST_REPORT.md](TEST_REPORT.md).

| ID | Status | What changed |
|---|---|---|
| F-01 | Fixed | Start-up refuses a missing, invalid or tiny knowledge base. `verify:build` ships `kb/` and asks a real question |
| F-02 | Fixed | Whole-number grounding, Bangla digits, separators, number words. Question numbers no longer ground an answer. Tests added |
| F-03 | Fixed | One shared client-address function, hop-based `TRUST_PROXY`, forged `X-Forwarded-For` entries ignored |
| F-04 | Fixed | Same change as F-01 |
| F-05 | Partly addressed | Retrieval measured on two new sets and tuned. Embeddings not added (untestable here). Recall@3 is 93% to 100% on all sets, all small and team-written |
| F-06 | Open, tooling added | Idempotent ingestion with lineage and a quality check exist. Real official documents still have to be supplied |
| F-07 | Open | Needs your decision (changes authentication) |
| F-08 | Partly addressed | Counters for the answer-checker added. Still in memory only |
| F-09 | Partly addressed | `.env.example` and `.gitignore` written. No CI, Dockerfile or LICENSE (need your choices) |
| F-10 | Fixed in docs | README now separates the Node 20 runtime requirement from the newer toolchain requirement |
| F-11 | Fixed | Rejection sampling |
| F-12 | Open (human) | Rule packs remain drafts. The software still refuses them in production |
| F-13 | Open (human) | No interviews, user tests, real-phone test, deployment smoke test or live evaluation yet |

### Extra problems found while implementing
- A JSON body of `null` left the request hanging (fixed).
- After a 413 the next request on the same connection could hang (fixed).
- Lower-case passport numbers were not redacted (fixed).
- A statement of age ("I am 17") could not find the under-18 passages (fixed).
- (Phase 3) Copying `.env.example` to `.env` silently switched off the demo consoles, and an active `LLM_PROVIDER=gemini` made a keyless start refuse. Both fixed; see `TEST_REPORT.md` section 5.
- Adding synonyms briefly made an out-of-scope question ("exchange rate of the dollar") answerable through typo repair; caught by the evaluation and fixed.

### The audit's unverified claims, now checked
The README's "391 tests" figure was reproduced exactly in the working copy once the omitted binaries (fonts, generated specimen photos, `packs/drafts/`) were supplied as stand-ins: 391 of 391 passed before any change. The two e2e failures seen in the audit came from the same omitted files; with stand-ins the suite passes (91 of 91 after the changes).

### Still not verified
Anything needing a live model key or a deployed host, accuracy on real photographs, accuracy on real official documents, and the full original ZIP (the audit worked from the text bundle only). Please run `npm test`, `npm run e2e` and `npm run readiness` on your full ZIP after merging.
