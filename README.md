# KagojReady (কাগজ রেডি)

**A Bangla and English assistant that makes public services easier to understand and access. Every answer shows where its information comes from, or honestly says "I don't know."**

Live Link: https://kagojready.onrender.com/

KagojReady is a **pre-check, never an approval**. Final decisions stay with the responsible authorities. It never invents eligibility rules, fees or legal requirements, and it never presents anything as an official decision.

Built for the *Citizen First* challenge (service access and satisfaction, RAG over government policies, secure identity, AI assistance, multilingual citizen help). "Citizen First" is the name of the challenge brief, not of this project.

## Contents

[What it does](#what-it-does) · [Architecture](#architecture) · [RAG pipeline](#rag-pipeline) · [Data lifecycle](#data-lifecycle) · [Technology stack](#technology-stack) · [AI and model details](#ai-and-model-details) · [Data storage](#data-storage) · [Install and run](#install-and-run) · [Environment settings](#environment-settings) · [Testing](#testing-and-verification) · [Deployment](#deployment) · [Screenshots](#screenshots) · [Security and privacy](#security-and-privacy) · [Limitations](#honest-limits) · [Future improvements](#future-improvements) · [Project layout](#project-layout)

## What it does

| Tool | Purpose |
|---|---|
| **Ask** | Guidance from official and reported sources, each shown with its date and status. Understands typos, romanized Bangla and plain statements of age ("I am 17"). Says so plainly when a service is not covered yet. |
| **Check documents** | Photograph your documents. A vision model reads them and readable, sourced rules decide. Two services today: **adult passport renewal** and **NID correction**. Their rules are marked *draft* until a named person verifies them. Includes a printable visit checklist with no personal data. |
| **Fill a form** | Checks each field as you type or speak (NID, mobile number, dates, names). Runs only on your device. |
| **Plain language** | Paste a notice or bill: difficulty, deadlines, amounts, penalties, hard words explained, and an AI rewrite where every point links to its source sentence and passes a number check. |
| **Report a problem** | Photo, AI-suggested category that **you confirm**, optional rounded location, duplicate detection ("me too"), tracking code, and a token-protected agency console. Ten local issue types. |
| **Dashboards** | `/agency.html` (tickets, status, CSV) and `/insights.html` (anonymous counters, including how often the answer checker had to refuse an AI answer). |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (plain JavaScript, strict CSP, no storage)"]
    UI["Ask / Check / Fill / Plain / Report"]
    V["Form validators (on device)"]
  end
  subgraph Server["Node.js server (node:http, one dependency: zod)"]
    API["Routes, limits, security headers"]
    ANS["Answer pipeline"]
    RET["Retriever (BM25 + bilingual synonyms)"]
    RULES["Rules engine (JSON packs)"]
    EXT["Photo reader (vision model)"]
    PLN["Plain-language analyser"]
    REP["Report service"]
    MET["Counters (memory only)"]
  end
  subgraph Data["Files on disk"]
    KB["kb/*.json (passages, glossary, routing)"]
    MAN["kb/ingest-manifest.json (lineage)"]
    PK["packs/*.json (rules)"]
    TK["tickets.jsonl + photos/ (reports only)"]
  end
  LLM["AI model: Gemini | Claude | local OpenAI-compatible"]
  UI --> API
  API --> ANS --> RET --> KB
  ANS -. "optional: answer from passages" .-> LLM
  API --> EXT -. "read one photo" .-> LLM
  EXT --> RULES --> PK
  API --> PLN
  API --> REP --> TK
  API --> MET
  KB --- MAN
```

Principles: **AI reads, rules decide**; every model output is checked; abstain when unsure; minimum data; everything that needs a model has a working non-AI path. Details: [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## RAG pipeline

```mermaid
flowchart TD
  Q["Question"] --> R["Hide personal numbers"]
  R --> O{"About a service we do not cover?"}
  O -- yes --> N["Say so, count the service id only"]
  O -- no --> W["Rewrite: romanized Bangla, typo repair, age statement to 'minor'"]
  W --> S["BM25 search with bilingual synonyms"]
  S --> G{"Enough of the question matched?"}
  G -- no --> A["Abstain: 'I could not find that'"]
  G -- yes --> P["Top 4 passages, each with source, date, status"]
  P --> M{"AI model configured?"}
  M -- no --> E["Show the source sentences"]
  M -- yes --> L["Model answers from numbered passages"]
  L --> C{"Has a valid citation, and every number is a whole number found in the cited passages?"}
  C -- yes --> D["Show the answer with its sources"]
  C -- no --> E
```

- **Index:** BM25 over the knowledge passages (title counts double). Passage sources: `kb/cards.json` (hand-written, each with source and date), cards derived from the rule packs, and documents added with `npm run ingest` (`kb/ingested/`).
- **Language handling:** Bangla and English stemming and stop words, a hand-written bilingual synonym list, a romanized-Bangla lexicon, typo repair (at most 1 to 2 slips, never on the first letter), and a rule that turns a clear statement of age below 18 into the under-18 passages.
- **Abstention:** a question must match at least half of its terms; services listed in `kb/out-of-scope.json` get a "not covered yet" reply.
- **Not used:** embeddings, a vector database, a reranker, graph retrieval, or generated "contextual" chunk summaries. On the current knowledge base (about 30 passages) none is needed, and none could be measured fairly here. See [Future improvements](#future-improvements).

## Data lifecycle

| Stage | What happens | Where |
|---|---|---|
| Acquire | Passages are written by hand from named sources, or a folder of `.txt`, `.md` and `.html` files is ingested | `kb/cards.json`, `npm run ingest` |
| Clean | Byte-order mark and invisible characters removed, Bangla joiners kept, HTML turned into text with headings | `src/kb/ingest.ts` |
| Split | By heading, then paragraph, then sentence (including the Bangla `।`), then overlapping word windows. Each passage keeps its section name | `src/kb/ingest.ts` |
| Validate | Every passage needs a title and text; "official" and ingested passages need a source with a valid, not-future date | `src/kb/audit.ts`, `npm run kb:check` |
| Record lineage | Each ingested file is recorded with its SHA-256, source, status, date and splitter version. Re-running skips unchanged files | `kb/ingest-manifest.json` |
| Serve | Loaded at start. A missing `kb/` stops the server instead of silently answering nothing | `src/kb/load.ts`, `src/server/index.ts` |
| Monitor | `npm run kb:check` warns about sources not retrieved for 180 days, passages in one language only, and ingested text with no lineage. Run it weekly from a scheduler | `scripts/kb-check.ts` |
| Retain / delete | Chat, photos, plain text: not stored. Report photos are purged 14 days after closure, 180 days at most | `src/reports`, [docs/ETHICS_AND_LIMITS.md](docs/ETHICS_AND_LIMITS.md) |

## Technology stack

| Part | Technology |
|---|---|
| Runtime | Node.js, TypeScript (ESM), run with `tsx`, bundled with esbuild for production |
| Server | Plain `node:http`. The only runtime dependency is `zod` |
| Front end | Plain JavaScript and CSS, no build step, no framework. Self-hosted Hind Siliguri font |
| Retrieval | Own BM25 index, bilingual synonym list, romanized-Bangla lexicon |
| Rules | JSON rule packs validated with `zod` |
| Tests | Vitest, jsdom, Playwright-core with Chromium, axe-core |
| AI | Gemini, Claude, or any OpenAI-compatible server (Ollama, vLLM) |

## AI and model details

| Task | Model sees | Result is checked by |
|---|---|---|
| Answer a question | The question (personal numbers hidden) and up to 4 numbered passages | A valid citation, and every number found as a whole number in the cited passages |
| Read a document photo | One photo and a field list | Schema, then deterministic rules decide |
| Rewrite plain language | Numbered sentences | Each point must cite a real sentence and use only numbers from it |
| Suggest a report category | One photo and the allowed category ids | Fixed id list, confidence of at least 0.6, and you confirm it |

All prompts are in [PROMPT_LIBRARY.md](PROMPT_LIBRARY.md), generated from the code. Providers are chosen with `LLM_PROVIDER` (`gemini`, `anthropic`, `local`). There is one model at a time, no model routing and no fine-tuning. No part of the system acts on its own: there are no autonomous agents, and no AI output ever approves, submits or changes anything.

## Data storage

| Data | Stored? | Where |
|---|---|---|
| Questions, answers, document photos, plain-language text, form entries | No | Memory for the length of the request only |
| Civic reports (category, rounded location, text, photo) | Only if reports are on (opt-in in production) | `REPORTS_DIR/tickets.jsonl` and `REPORTS_DIR/photos/` (one server instance) |
| Usage counters | Counters only, no text or identifiers | Memory, reset on restart |
| Knowledge base, rule packs, ingest lineage | Yes | `kb/`, `packs/` in the project |

## Install and run

Requires Node.js 20 or newer to run the app. Running the full test suite and the browser tests needs a newer Node (22.22 or newer, or 24.15 or newer) because of the test tools.

```
npm install
npm run demo          # open http://localhost:3000
```

Demo mode needs no key and no internet. Answers come from the sources without AI. The document check does not read photos in demo mode, and the report form asks you to choose the category. The agency console and the dashboard print their tokens when the server starts.

### With a real AI model

```
cp .env.example .env      # Windows: copy .env.example .env
                          # then open .env, remove the # before GEMINI_API_KEY and paste your key
npm run check:llm         # tests the key and reads two sample photos
npm run start:dev
```

Without any key, `npm run start:dev` still starts: questions are answered from the sources and document checks return 503. Step-by-step guide: [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md). Free AI tiers may use what you send, so use only the sample photos in `testdata/specimens/`. For a local model set `LLM_PROVIDER=local`, `LLM_MODEL` and optionally `LLM_BASE_URL`.

### Adding knowledge

```
npm run ingest -- ./my-notices --label "Ward office notices" --url https://example.gov.bd/notices --status official
npm run ingest -- ./my-notices --label "..." --url https://... --dry-run     # see what would change
npm run kb:check                                                              # quality and freshness report
```

## Environment settings

Copy `.env.example` to `.env`. Every variable the code reads is listed there with an explanation. The ones you will most often need:

| Variable | Purpose |
|---|---|
| `LLM_PROVIDER`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `LLM_MODEL` | Choose and configure the AI model |
| `LLM_BASE_URL`, `LLM_API_KEY` | A local or sovereign OpenAI-compatible model |
| `TRUST_PROXY` | Number of reverse proxies in front of the server (see Deployment) |
| `ENABLE_REPORTS`, `AGENCY_TOKEN`, `REPORTS_DIR` | Civic reports and the agency console |
| `INSIGHTS_TOKEN` | Turns on the anonymous dashboard |
| `ALLOW_DRAFT_PACKS` | Allows unverified rule packs for a labelled pilot only |

## Testing and verification

Run these yourself. Numbers below are from the last run in the improvement phase, in a working copy that had stand-in fonts and generated specimen photos (see [TEST_REPORT.md](TEST_REPORT.md) for exactly what was and was not run).

| Command | Result |
|---|---|
| `npm run typecheck` | No errors |
| `npm test` | 507 tests pass in 36 files |
| `npm run e2e` | 91 real-browser checks pass in Chromium, including accessibility (WCAG 2.x A/AA) scans, no CSP violations, no browser storage, and photo location data removed |
| `npm run eval:rag` | Recall@3 100% / 100% / 95% on the three original sets and 94% / 93% on two newer sets; no off-topic question answered in any set |
| `npm run eval:noisy` | Typo and romanized-Bangla questions: recall@3 100%, no off-topic answer |
| `npm run verify:build` | The production bundle starts, loads the knowledge base and answers a question with sources |
| `npm run kb:check` | 0 errors, 0 warnings on the shipped knowledge base |
| `npm run readiness` | **NO-GO for production**: the open items are people-dependent (verified rules, live accuracy, user tests) |

The two newer question sets ("fresh A" and "fresh B") were written before the retrieval vocabulary was extended. Their first results were 72% and 78% recall@3. The vocabulary was then extended using the misses on set A, so set A is no longer unseen and set B is only partly unseen. All sets are small and written by the team: they are regression checks, not benchmarks. Not yet measured: accuracy on real photos and on the AI category suggestion (`npm run eval:live` needs an API key), and any real-user outcome.

## Deployment

1. Build and check: `npm run build` and `npm run verify:build`.
2. Start with `NODE_ENV=production npm start`. Production refuses demo mode, the free AI tier, missing keys and draft rule packs.
3. Behind a reverse proxy set `TRUST_PROXY` to the number of proxies (usually 1). Without it every visitor shares the proxy's address in the rate limits. With the wrong number, limits can be bypassed or applied to everyone at once.
4. To keep reports: `ENABLE_REPORTS=1`, `AGENCY_TOKEN` (16+ characters) and `REPORTS_DIR` on persistent storage. One server instance only.
5. Deploy the whole project folder including `kb/` and `packs/`. The server stops at start-up with a clear message if `kb/` is missing.
6. After deploying: `npm run smoke -- https://your-host`. Schedule `npm run kb:check` weekly.

There is no Dockerfile or CI file in this project yet.

## Screenshots

`npm run screenshots` regenerates the mobile-width screenshots and a contact sheet (the one in the project shows 27 screens) from the running app into `screenshots-pack/`. They cover the first-use consent notice, the Ask lane (answer with sources, "how I answered", service not covered, off-topic refusal, romanized Bangla, typo repair), document check (form, ready, not ready), the form coach, the plain-language reader (including an AI point removed by the number check), the report flow (form, photo with suggested category, tracking code, similar report, status check), the larger-text setting, the agency console and the insights dashboard. They are taken in demo mode, so check results are not read from photos and dashboard numbers are synthetic, which the screens themselves say. The images are not part of the change package; they stay in your project's `Screenshots/` folder.

## Security and privacy

No accounts, cookies or browser storage. Chat, document photos, plain-language text and the form coach store nothing; only civic reports are stored (opt-in in production). Personal numbers (phone, NID-length numbers, passport-style numbers, e-mail) are hidden before any text reaches an AI. Names, addresses and dates of birth are **not** detected. Photos lose their location data on the phone and again on the server. Report locations are rounded to about 110 m. Public tracking shows only status and office, never a report's text, place or photo.

Controls, all covered by tests: strict content-security policy, per-address rate limits that cannot be dodged by forging `X-Forwarded-For`, constant-time token comparison with a lockout, separate tokens for the agency console and the dashboard, path-traversal protection, request size limits, CSV formula neutralisation, and a model-answer checker so an AI cannot add a fee or date the sources do not state. Details and known limits: [docs/ETHICS_AND_LIMITS.md](docs/ETHICS_AND_LIMITS.md).

One limit worth stating: the answer checker trusts the passages. A wrong or tampered passage in the knowledge base would be repeated faithfully, which is why each passage carries a source, a date and a status, and why `npm run kb:check` exists.

## Honest limits

- Rules for the two services are **drafts** until verified by a named person (`npm run verify-sheet`, `npm run promote-pack`).
- The knowledge base is small (about 30 passages). Real bylaws or policy documents have not been ingested yet, so scale and accuracy on them are untested apart from a synthetic 30,000-passage speed test.
- Retrieval is word-based. Questions worded very differently from the sources can be refused; refusal is the safe failure and tells the person to ask the office.
- The report routing table and the plain-language glossary are drafts awaiting expert review.
- Reports go to KagojReady's own agency console and CSV export; they are **not** sent into any government system.
- The AI rewrite check covers numbers and sources, not meaning, so every point links to its original sentence. English number words are checked; Bangla number words are not.
- The agency console uses one shared token. There are no per-user accounts, roles or audit log.
- Usage counters are in memory and reset on restart. Token counts and costs are not measured.
- `npm run readiness` reports **NO-GO for production** until people-dependent gates (verification, live accuracy, user tests) are closed.

## Future improvements

1. Ingest real official documents and build a sealed evaluation set from them (about 100 questions).
2. If recall on that set is low, test local multilingual embeddings with a plain file index fused with the existing BM25 (no database), and keep BM25 as the fallback. Not done because model downloads could not be tested in the build environment.
3. Per-user agency accounts with roles and an audit log.
4. A Dockerfile and a CI workflow.
5. Token and cost counters, and an optional fallback from one AI provider to another.

## Project layout

```
public/    front end (plain JavaScript, no build step): app.js, lanes/, lib/validate.mjs, agency page, dashboard
src/       server, answer pipeline, retrieval, plain language, civic reports, rules engine, privacy and security controls
kb/        knowledge passages, glossary, out-of-scope services, report categories and routing (draft), ingest manifest
packs/     the rules for each document-check service
evidence/  templates and records for the human-evidence gates (interviews, user tests, verification)
tests/ eval/ e2e/   automated tests, retrieval evaluations, real-browser suite
scripts/   tooling (screenshots, readiness, pack scaffolding, ingestion, knowledge-base check, prompt library)
docs/      LOCAL_SETUP, ARCHITECTURE, ADD_A_SERVICE, ETHICS_AND_LIMITS, rule-verification templates
```

Other documents: [PROJECT_AUDIT_REPORT.md](PROJECT_AUDIT_REPORT.md), [IMPLEMENTATION_CHANGELOG.md](IMPLEMENTATION_CHANGELOG.md), [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md), [TEST_REPORT.md](TEST_REPORT.md), [PROMPT_LIBRARY.md](PROMPT_LIBRARY.md).

Adding a service is a data file, not code: see [docs/ADD_A_SERVICE.md](docs/ADD_A_SERVICE.md).
