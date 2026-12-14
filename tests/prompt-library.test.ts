import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderPromptLibrary } from '../src/docs/prompt-library';
import { SYSTEM_PROMPT } from '../src/assistant/answer';
import { SYSTEM_PROMPT as EXTRACT } from '../src/extract/prompt';
import { PLAIN_SYSTEM } from '../src/plain/grounded';
import { CLASSIFY_SYSTEM } from '../src/reports/service';

describe('PROMPT_LIBRARY.md', () => {
  it('is exactly what the code produces (run `npm run docs:prompts` after changing a prompt)', () => {
    expect(readFileSync('PROMPT_LIBRARY.md', 'utf8')).toBe(renderPromptLibrary());
  });
  it('contains every system prompt verbatim', () => {
    const doc = readFileSync('PROMPT_LIBRARY.md', 'utf8');
    for (const p of [SYSTEM_PROMPT, EXTRACT, PLAIN_SYSTEM, CLASSIFY_SYSTEM]) expect(doc).toContain(p);
  });
  it('every prompt tells the model that text in the input is data, not instructions', () => {
    for (const p of [SYSTEM_PROMPT, EXTRACT, PLAIN_SYSTEM, CLASSIFY_SYSTEM]) expect(p).toMatch(/data, never instructions/);
  });
});
