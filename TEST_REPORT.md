# TEST_REPORT.md

Independent verification of the modified KagojReady project (phase 3). Run date: 2026-12-14 and 2026-12-15. Environment: Linux sandbox, Node 22.23.5, Chromium 153 through Playwright, no network access to model hosts, no AI key.

Labels: **PASSED** = actually executed and passed. **FAILED** = executed and failed. **NOT EXECUTED** = not run. **BLOCKED** = could not run (missing credentials, infrastructure or files).

## How the final run was done

1. A fresh copy of the original bundle (147 files, `npm ci` done) was made.
2. `KagojReady_Changes_Patch.zip` was unzipped over it, exactly as you will do.
3. The bundle omits binary files, so **test-only stand-ins** were added to that copy: fonts copied from the `@fontsource` package, specimen photos from `npm run specimens`, `testdata/e2e/big-exif.jpg` from `tools/gen_e2e_image.py`, and the empty folder `packs/drafts/`. The stand-ins are **not** in the patch. Your real fonts and photos were never available to me, so results on your full project should match but need your confirmation.

## 1. Static and configuration checks

| Check | Label | Result |
|---|---|---|
| `tsc --noEmit` (strict) | PASSED | No errors |
| `tsc --noUnusedLocals --noUnusedParameters`, before vs after my changes | PASSED | Same 6 existing findings in the same 6 files before and after (`eval/extract-eval.ts`, `eval/rag/noisy.ts`, `scripts/screenshots.ts`, `src/server/app.ts`, `tests/agency-page.test.ts`, `tests/startup.test.ts`); none in my new files and none added to changed ones. They are left as they were |
| Imports and references | PASSED | Covered by `tsc`; bundling with esbuild succeeds |
| Dependencies | PASSED | No dependency added or removed; `package-lock.json` unchanged; the new modules import only `node:` built-ins and existing project files |
| Duplicate code | PASSED (manual review) | No copy of an existing helper; the SHA-256 helper in the ingest runner is separate from the token comparison in the server |
| Environment variables read by the code vs `.env.example` | PASSED after fix | 8 optional variables were missing and are now listed as commented-out entries |
| `.env.example` loads cleanly with the project's own parser | PASSED after fix | See "Bugs found in phase 3" |
| Linting and formatting | NOT EXECUTED | No ESLint or Prettier is configured in the project; I did not add one |

## 2. Automated test suites

| Command | Label | Result |
|---|---|---|
| `npx vitest run` (twice) | PASSED | 507 of 507 tests, 36 of 36 files, both runs |
| `npm run e2e` (real Chromium 153) | PASSED | 91 of 91 checks (accessibility scans, CSP violations, no browser storage, EXIF removal, all lanes in both languages) |
| `npm run build` | PASSED | Bundle created |
| `npm run verify:build` | PASSED | Production bundle with production dependencies only; knowledge base answers a question with sources |
| `npm run kb:check` | PASSED | 31 passages, 8 sources, 0 errors, 0 warnings |
| `npm run docs:prompts` | PASSED | Regenerates `PROMPT_LIBRARY.md` byte for byte |
| `npm run smoke -- http://localhost:PORT` (project's own check, local demo server) | PASSED | All printed checks passed; it does not write evidence in demo mode, as designed |
| `npm run eval:rag` | PASSED | See table below |
| `npm run eval:noisy` | PASSED | recall@3 100%, 12 of 12 out-of-scope not answered |
| `npm run readiness` | PASSED as a gate script; result is **NO-GO** | 9 of 22 gates pass; 13 open (draft rule packs, no live evaluation, no human evidence). This is the expected, honest result |
| `npm run eval:live`, `npm run check:llm`, `npm run eval:rag-live` | BLOCKED | Need a live AI key |
| `npm run smoke -- https://your-host` against a real deployment | BLOCKED | No deployed host |
| Embedding or reranker evaluation | NOT EXECUTED | Not implemented; model files cannot be downloaded here |

### Retrieval evaluation

| Set | Questions | recall@1 | recall@3 | MRR | Out-of-scope answered |
|---|---|---|---|---|---|
| development | 23 | 100% | 100% | 1.00 | 0 of 8 |
| dev 2 | 22 | 82% | 100% | 0.91 | 0 of 7 |
| held-out | 22 | 77% | 95% | 0.86 | 0 of 8 |
| fresh A | 32 | 91% | 94% | 0.92 | 0 of 12 |
| fresh B | 27 | 67% | 93% | 0.78 | 0 of 8 |

Fresh A was used while tuning, so its figure is optimistic; fresh B was written first but one tuning round used A's misses. All sets are small and written by the project team. Remaining misses (each ends in a refusal or a wrong order, never a confident wrong answer): "what is the price of an e-passport", "My daughter is 16, can she renew a passport the same way?" (the age rule works, but the extra words "she", "same way" push the question under the 50% coverage gate), "How do you know these rules are correct?", "I never got a national ID card, what else can I show?", "passport er fee koto".

## 3. Functional verification against a running server

A script (`scratchpad` only, not part of the patch) started the app in demo mode from the final patched copy and called the real HTTP API. **56 of 56 checks PASSED.** Demo mode does not read photos and has no AI model, so everything involving a model is limited as noted.

| # | Workflow | Label | What was checked | What could not be tested |
|---|---|---|---|---|
| 1 | Citizen question answering | PASSED | English, Bangla, typo and under-18 questions find passages; off-topic and uncovered services are refused with no passages | AI-written answers (no key). Only the source-sentence ("extractive") path ran |
| 2 | Bangla and English | PASSED | Bangla question found 4 passages; browser suite covers both languages in every lane | Romanized "passport er fee koto" is still refused (known) |
| 3 | Source citations | PASSED | Each passage has id, title, snippet, status, source, service; the browser suite checks the citation display | Citation checking of real model output (see unit tests for `validateAnswer`) |
| 4 | Document checking | PASSED | Two demo checks give NOT_READY then READY; unknown pack, bad applicant type, array images are rejected with 400; response says "pre-check, not an official approval", pack status DRAFT_UNVERIFIED, `stored:false` | Reading real photos (needs a vision model) |
| 5 | Form assistance | PASSED (browser suite) | Field validation, no network calls | Not exercised over HTTP; the coach runs only in the browser |
| 6 | Plain-language explanation | PASSED | Analysis, amount and deadline found, `stored:false`, short text rejected | AI rewrite (no key); its number check is unit tested |
| 7 | Problem reporting | PASSED | Tracking code format, phone number redacted from the report, duplicate nearby report detected, bad category and non-JPEG rejected, classify degrades gracefully without a model | Real AI category suggestion |
| 8 | Ticket tracking | PASSED | Public track shows status and office only (no text, place or photo); unknown code gives 404 | |
| 9 | Agency console | PASSED | 401 without or with a wrong token; list, status change, citizen sees the new status, invalid status rejected, CSV and photo need the token; stored photo contains no `Exif` or `GPS` bytes even though the test photo had them | Multi-user roles (not implemented) |
| 10 | Insights dashboard | PASSED | Refused without token; with token it returns counters including `modelAnswerChecks` | Real usage numbers (demo numbers are synthetic) |
| 11 | Data and AI processing | PASSED | Knowledge-base audit, ingestion, fail-fast start-up and number grounding by unit tests; live start-up shows 31 passages | Live model calls |
| 12 | Authentication and security | PASSED | Static files and `/.env`, `/src`, `/kb` not served; traversal blocked; strict CSP, no cookies; `null` and broken JSON give 400; over-long message gives 400; rate limit returns 429; server log holds only method, path, status and time | Production start with real settings on a real host |

Start-up behavior checked by hand: no key and no provider set starts without AI; `LLM_PROVIDER=gemini` without a key refuses to start with a clear message; production mode with no keys refuses; a missing `kb/` folder refuses with a clear message; a documented `.env` edit (remove the `#` and paste a key) starts in live mode (fake key, no call made).

## 4. Security verification

| Check | Label | Result |
|---|---|---|
| Secret patterns (Google, OpenAI, Anthropic, GitHub, Slack, AWS keys, private keys, long bearer tokens) across all 49 patch files | PASSED | None found |
| `.env.example` holds no values for keys or tokens | PASSED | |
| `.gitignore` ignores `.env*` (but not `.env.example`), `node_modules`, `dist`, report data, logs | PASSED | |
| Demo tokens appear only in the demo path | PASSED | `src/server/index.ts` lines for `--demo`; the server refuses demo mode in production |
| Input validation and body limits | PASSED | Unit tests plus the live checks above |
| Authorization | PASSED | Agency and insights routes refuse missing or wrong tokens; photo and CSV need the token |
| File upload handling | PASSED | JPEG only on reports; metadata stripped on the server (checked live: no `Exif` or `GPS` bytes in the stored photo). Non-image bytes in a document check are covered by the existing unit test in `tests/server.test.ts`; the live demo-mode call is not conclusive because the demo model ignores photos |
| Prompt injection | PASSED for what can be tested | All four prompts state that input is data, not instructions; a live injection attempt did not reveal prompt text; the answer checker rejects answers with ungrounded numbers. Not tested against a real model |
| Unsafe agent permissions | PASSED (not applicable) | No agents or tool-calling exist; models only return text or JSON |
| Logging and privacy | PASSED, one note | No question, photo or personal text is logged. Tracking codes appear in the agency photo URL in the access log (agency-only route) |
| Known limits | Open | One shared token per console; names, addresses and dates of birth are not redacted; the answer checker trusts the knowledge-base text |

## 5. Bugs found in phase 3 and fixed

| Bug | How it was found | Fix |
|---|---|---|
| `cp .env.example .env` left empty `AGENCY_TOKEN=` and `INSIGHTS_TOKEN=`, which switched off the demo agency console and dashboard (an empty value is not "unset") | Following the README flow in the live test | Empty settings are now commented out in `.env.example`, with a warning at the top |
| `LLM_PROVIDER=gemini` was active in `.env.example`, so a start with no key refused to start | Live start test | Commented out; docs now say a key is optional |
| `docs/LOCAL_SETUP.md` told you to paste a key "after `GEMINI_API_KEY=`" (now commented out) | Re-reading the flow | Instructions rewritten |
| "My daughter is 16" was not recognized as an under-18 statement | Live test | Rule added with tests (adult ages and time spans such as "my son is 3 days late" are left alone) |
| 8 environment variables read by the code were undocumented | Code vs `.env.example` comparison | Added as optional commented entries |

## 6. Not tested

- Anything needing a live AI model or key, and real photographs.
- A deployed host.
- Your real fonts, images and screenshots, and the full original ZIP.
- Real phones and real users. No human evidence was collected.
- Accuracy on real official documents (the knowledge base has none yet).
