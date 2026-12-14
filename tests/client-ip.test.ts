import { afterAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readdirSync, readFileSync } from 'node:fs';
import { parseTrustProxy, resolveClientIp } from '../src/server/client-ip';
import { createApp } from '../src/server/app';
import { parsePack } from '../src/pack/load';
import { buildKb, Retriever } from '../src/kb/load';

describe('resolveClientIp', () => {
  it('uses the socket address when no proxy is trusted, whatever the header says', () => {
    expect(resolveClientIp('6.6.6.6', '10.0.0.5', 0)).toBe('10.0.0.5');
  });
  it('with one trusted proxy, uses the LAST entry, which the proxy wrote', () => {
    expect(resolveClientIp('6.6.6.6, 203.0.113.9', '10.0.0.5', 1)).toBe('203.0.113.9');
    expect(resolveClientIp('203.0.113.9', '10.0.0.5', 1)).toBe('203.0.113.9');
  });
  it('with two trusted proxies, uses the second from the end', () => {
    expect(resolveClientIp('6.6.6.6, 203.0.113.9, 10.1.1.1', '10.0.0.5', 2)).toBe('203.0.113.9');
  });
  it('falls back to the socket when the header is missing, too short or not an address', () => {
    expect(resolveClientIp(undefined, '10.0.0.5', 1)).toBe('10.0.0.5');
    expect(resolveClientIp('203.0.113.9', '10.0.0.5', 2)).toBe('10.0.0.5');
    expect(resolveClientIp('not-an-ip', '10.0.0.5', 1)).toBe('10.0.0.5');
    expect(resolveClientIp(undefined, undefined, 0)).toBe('unknown');
  });
  it('reads IPv6 and repeated headers', () => {
    expect(resolveClientIp('2001:db8::1', '10.0.0.5', 1)).toBe('2001:db8::1');
    expect(resolveClientIp(['6.6.6.6', '203.0.113.9'], '10.0.0.5', 1)).toBe('203.0.113.9');
  });
});

describe('parseTrustProxy', () => {
  it('reads 1, true, a small number, and ignores everything else', () => {
    expect([parseTrustProxy('1'), parseTrustProxy('true'), parseTrustProxy('2'), parseTrustProxy('99')]).toEqual([1, 1, 2, 5]);
    expect([parseTrustProxy(undefined), parseTrustProxy('0'), parseTrustProxy('yes'), parseTrustProxy('-1'), parseTrustProxy('1.5')]).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('rate limits cannot be dodged by forging X-Forwarded-For', () => {
  const packs = readdirSync('tests/fixtures/packs').map((f) => parsePack(JSON.parse(readFileSync(`tests/fixtures/packs/${f}`, 'utf8'))));
  const retriever = new Retriever(buildKb(packs));
  const open: Server[] = [];
  const start = (o: object) => new Promise<string>((r) => {
    const s = createApp({ llm: null, packs, retriever, log: () => {}, rateLimit: { max: 2, windowMs: 60_000, chatMax: 3 }, ...o }); open.push(s);
    s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${(s.address() as AddressInfo).port}`));
  });
  afterAll(() => open.forEach((s) => s.close()));
  const codes = async (url: string, forged: (i: number) => string) => {
    const out: number[] = [];
    for (let i = 0; i < 6; i++) out.push((await fetch(`${url}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': forged(i) }, body: JSON.stringify({ message: 'How long does NID correction take', lang: 'en' }) })).status);
    return out;
  };
  it('behind one proxy, a new fake first entry on every request still hits the limit', async () => {
    const url = await start({ trustProxy: true });
    const c = await codes(url, (i) => `6.6.6.${i}, 203.0.113.9`);
    expect(c.filter((x) => x === 429).length).toBeGreaterThan(0);
  });
  it('with no proxy trusted, the header is ignored completely', async () => {
    const url = await start({});
    const c = await codes(url, (i) => `203.0.113.${i}`);
    expect(c.filter((x) => x === 429).length).toBeGreaterThan(0);
  });
});
