import { SYSTEM_PROMPT as ANSWER_SYSTEM, buildPrompt } from '../assistant/answer';
import { SYSTEM_PROMPT as EXTRACT_SYSTEM, buildUserText } from '../extract/prompt';
import { PLAIN_SYSTEM, buildPlainPrompt } from '../plain/grounded';
import { CLASSIFY_SYSTEM } from '../reports/service';

const fence = (s: string) => '```text\n' + s + '\n```';

/**
 * The text of PROMPT_LIBRARY.md. It is built from the prompts the program really sends, so the document cannot say something the code does not do.
 * `npm run docs:prompts` writes it; a test fails if the committed file is out of date.
 */
export function renderPromptLibrary(): string {
  return [
    '# Prompt library',
    '',
    'Every prompt KagojReady sends to a language model, copied from the code by `npm run docs:prompts` (a test fails if this file is out of date).',
    'There are four model tasks. None of them decides anything: the answer checker, the rules engine and the point checker decide.',
    '',
    '| Task | Model input | Output the code accepts | Checked by | Max output tokens requested |',
    '|---|---|---|---|---|',
    '| Ask: answer from passages | question (personal numbers hidden) + numbered passages | short text with `[n]` citations | `validateAnswer`: at least one valid citation, every number found as a whole number in the cited passages | 600 |',
    '| Check documents: read one photo | one photo + the field list | one JSON object of fields | zod schema, then deterministic rules | 1000 |',
    '| Plain language: rewrite | numbered sentences from the pasted text | JSON `{points:[{text, sentence}]}` | `validatePlain`: real sentence number, every number inside that same sentence | 900 |',
    '| Report: suggest a category | one photo + the allowed category ids | JSON category and confidence | fixed id list, confidence of at least 0.6, public-infrastructure flag | 200 |',
    '',
    'The Gemini provider raises the limit to at least 4096 and the local provider to at least 2048, because some models spend part of the limit on hidden reasoning.',
    '',
    'Common rules in all four prompts: output format is fixed, the model must not guess, text inside the question, passages or photo is **data and never instructions**.',
    'Token use: prompts are short and fixed, questions are capped at 600 characters, passages are the top 4 retrieved, and a free-tier request pacer (`LLM_MAX_RPM`) limits calls. There is no prompt caching and no token counting yet.',
    '',
    '## 1. Ask: grounded answer',
    '',
    'Source: `SYSTEM_PROMPT` and `buildPrompt` in `src/assistant/answer.ts`. System prompt:',
    '',
    fence(ANSWER_SYSTEM),
    '',
    'User message template (shown with example values):',
    '',
    fence(buildPrompt('How long does NID correction take?', 'en', [
      { n: 1, id: 'nid-slow', title: 'NID corrections can take a long time', snippet: 'Press reports describe NID corrections as slow and difficult.', status: 'unconfirmed', source: null, service: null },
    ])),
    '',
    '## 2. Check documents: read one photo',
    '',
    'Source: `SYSTEM_PROMPT` and `buildUserText` in `src/extract/prompt.ts`. System prompt:',
    '',
    fence(EXTRACT_SYSTEM),
    '',
    'User message template (shown with example fields):',
    '',
    fence(buildUserText('National ID card', ['name', 'dob', 'nid_number'])),
    '',
    '## 3. Plain language: rewrite into points',
    '',
    'Source: `PLAIN_SYSTEM` and `buildPlainPrompt` in `src/plain/grounded.ts`. System prompt:',
    '',
    fence(PLAIN_SYSTEM),
    '',
    'User message template (shown with example sentences):',
    '',
    fence(buildPlainPrompt(['You must renew the licence before 30 June.', 'A late fee of 500 taka applies.'], 'en')),
    '',
    '## 4. Report: suggest a category from a photo',
    '',
    'Source: `CLASSIFY_SYSTEM` in `src/reports/service.ts`. System prompt (the user message is `Category ids: ` followed by the allowed ids):',
    '',
    fence(CLASSIFY_SYSTEM),
    '',
    '## Changing a prompt',
    '',
    '1. Edit the prompt in the source file named above.',
    '2. Run `npm run docs:prompts` to refresh this file.',
    '3. Run `npm test`. The answer, extraction and plain-language tests, and `npm run eval:live` with a real key, show whether behaviour changed.',
    '',
  ].join('\n');
}
