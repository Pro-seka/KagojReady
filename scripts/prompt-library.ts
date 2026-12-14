// Writes PROMPT_LIBRARY.md from the prompts in the code. Usage: npm run docs:prompts
import { writeFileSync } from 'node:fs';
import { renderPromptLibrary } from '../src/docs/prompt-library';
writeFileSync('PROMPT_LIBRARY.md', renderPromptLibrary());
console.log('Wrote PROMPT_LIBRARY.md');
