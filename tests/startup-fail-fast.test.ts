import { describe, expect, it } from 'vitest';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildKb } from '../src/kb/load';
import { loadGlossary } from '../src/plain/glossary';
import { loadOutOfScope } from '../src/assistant/scope';

describe('required content files fail loudly', () => {
  it('buildKb throws when cards.json is missing, with a message that says where it looked', () => {
    expect(() => buildKb([], { cardsPath: 'nope/cards.json' })).toThrow(/knowledge base \(cards\.json\) not found at "nope\/cards\.json"/);
  });
  it('buildKb can still be used with packs only when a test asks for that explicitly', () => {
    expect(buildKb([], { cardsPath: 'nope/cards.json', ingestedDir: 'nope/ingested', allowMissing: true })).toEqual([]);
  });
  it('buildKb names the file when the JSON is broken', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kr-badjson-')); const bad = join(dir, 'cards.json'); writeFileSync(bad, '{ not json');
    try { expect(() => buildKb([], { cardsPath: bad })).toThrow(/is not valid JSON/); } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('glossary and out-of-scope list throw unless the caller says they are optional', () => {
    expect(() => loadGlossary('nope/glossary.json')).toThrow(/glossary was not found/);
    expect(() => loadOutOfScope('nope/out.json')).toThrow(/out-of-scope service list was not found/);
    expect(loadGlossary('nope/glossary.json', true)).toEqual([]);
    expect(loadOutOfScope('nope/out.json', true)).toEqual([]);
  });
});

describe('the server refuses to start without the kb/ folder', () => {
  it('exits with a clear message instead of serving empty answers', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kr-nokb-'));
    try {
      cpSync('packs', join(dir, 'packs'), { recursive: true });
      const r = spawnSync(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('src/server/index.ts'), '--demo'], { cwd: dir, encoding: 'utf8', timeout: 60_000, env: { PATH: process.env.PATH ?? '', KAGOJREADY_ENV_FILE: 'none', PORT: '0' } });
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/Refusing to start: The knowledge base \(cards\.json\) not found/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 70_000);
});
