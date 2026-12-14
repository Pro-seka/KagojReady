import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { request } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { createApp } from '../src/server/app';
import { parsePack } from '../src/pack/load';
import { buildKb, Retriever } from '../src/kb/load';
import { loadGlossary } from '../src/plain/glossary';
import { loadOutOfScope } from '../src/assistant/scope';
import { ReportService, loadReportConfig } from '../src/reports/service';
import { MemoryTicketStore } from '../src/reports/store';
import { Metrics } from '../src/insights/metrics';

const packs = readdirSync('tests/fixtures/packs').map((f) => parsePack(JSON.parse(readFileSync(`tests/fixtures/packs/${f}`, 'utf8'))));
const AGENCY = 'agency-token-0123456789', INSIGHTS = 'insights-token-0123456789';
let server: Server, base: string, port: number;
beforeAll(() => new Promise<void>((resolve) => {
  const reports = new ReportService(loadReportConfig(), new MemoryTicketStore(), null);
  server = createApp({ llm: null, chatLlm: null, packs, retriever: new Retriever(buildKb(packs)), glossary: loadGlossary(), outOfScope: loadOutOfScope(), reports, agencyToken: AGENCY, insightsToken: INSIGHTS, metrics: new Metrics(), log: () => {}, trustProxy: true, rateLimit: { max: 5000, windowMs: 60_000 } });
  server.listen(0, '127.0.0.1', () => { port = (server.address() as AddressInfo).port; base = `http://127.0.0.1:${port}`; resolve(); });
}));
afterAll(() => server.close());

let n = 10;
/** A fresh client address per request, so the agency lockout (which works, see below) does not hide a missing check. */
const ipOf = () => ({ 'x-forwarded-for': `198.51.100.${(n++ % 250) + 1}` });
/** fetch() normalises "../" in URLs, so attack paths are sent as raw HTTP request lines. */
const raw = (path: string) => new Promise<{ status: number; body: string }>((resolve, reject) => {
  const r = request({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve({ status: res.statusCode ?? 0, body: b })); });
  r.on('error', reject); r.end();
});

const AGENCY_ROUTES: Array<[string, string]> = [['GET', '/api/agency/tickets'], ['POST', '/api/agency/status'], ['GET', '/api/agency/export.csv'], ['GET', '/api/agency/photo/KR-ABCD-EFGH']];
describe('agency endpoints need the exact token', () => {
  const call = (m: string, p: string, h: Record<string, string> = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...ipOf(), ...h }, body: m === 'POST' ? '{}' : undefined });
  it.each(AGENCY_ROUTES)('%s %s rejects no token, a wrong token, a prefix of the token and the token without "Bearer"', async (m, p) => {
    for (const h of [{} as Record<string, string>, { authorization: 'Bearer wrong-token-0123456789' }, { authorization: `Bearer ${AGENCY.slice(0, -1)}` }, { authorization: AGENCY }, { authorization: `Bearer ${AGENCY}x` }, { authorization: `bearer ${INSIGHTS}` }])
      expect((await call(m, p, h)).status, JSON.stringify(h)).toBe(401);
  });
  it('the insights token does not open the agency console, and the agency token does not open insights', async () => {
    expect((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: `Bearer ${INSIGHTS}`, ...ipOf() } })).status).toBe(401);
    expect((await fetch(`${base}/api/insights`, { headers: { authorization: `Bearer ${AGENCY}`, ...ipOf() } })).status).toBe(401);
  });
  it('the right token works', async () => { expect((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: `Bearer ${AGENCY}`, ...ipOf() } })).status).toBe(200); });
  it('guessing from one address is locked out, and a different address is not affected', async () => {
    const one = { 'x-forwarded-for': '203.0.113.77' }; const codes: number[] = [];
    for (let i = 0; i < 14; i++) codes.push((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: 'Bearer nope', ...one } })).status);
    expect(codes[0]).toBe(401); expect(codes.at(-1)).toBe(429);
    expect((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: `Bearer ${AGENCY}`, ...one } })).status).toBe(429);       // even the right token waits out the lockout
    expect((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: `Bearer ${AGENCY}`, ...ipOf() } })).status).toBe(200);
  });
  it('forging the start of X-Forwarded-For does not escape a lockout', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 14; i++) codes.push((await fetch(`${base}/api/agency/tickets`, { headers: { authorization: 'Bearer nope', 'x-forwarded-for': `10.9.9.${i}, 203.0.113.88` } })).status);
    expect(codes.at(-1)).toBe(429);
  });
  it('responses to the agency console are never cached', async () => {
    const r = await fetch(`${base}/api/agency/tickets`, { headers: { authorization: `Bearer ${AGENCY}`, ...ipOf() } }); expect(r.headers.get('cache-control')).toMatch(/no-store/);
  });
});

describe('static files: only the public folder, only known file types', () => {
  it.each(['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/../../etc/passwd', '/public/../kb/cards.json', '/..\\package.json', '/%00', '/kb/cards.json', '/src/server/app.ts', '/package.json', '/.env', '/tickets/x.jsonl'])('%s is not served', async (p) => {
    const r = await raw(p); expect([400, 404]).toContain(r.status); expect(r.body).not.toMatch(/"name":\s*"kagojready"|root:|kb_version|ALLOW_DRAFT/i);
  });
});

describe('inputs', () => {
  const post = (p: string, body: string, h: Record<string, string> = { 'content-type': 'application/json' }) => fetch(base + p, { method: 'POST', headers: h, body });
  it('rejects malformed JSON, wrong content types and oversized bodies without crashing', async () => {
    expect((await post('/api/chat', '{ not json')).status).toBe(400);
    expect((await post('/api/chat', JSON.stringify({ message: 'hi' }), { 'content-type': 'text/plain' })).status).toBeGreaterThanOrEqual(400);
    expect((await post('/api/chat', JSON.stringify({ message: 'x'.repeat(3_000_000) }))).status).toBe(413);
    expect((await fetch(`${base}/api/services`)).status).toBe(200);     // and the server is still up
  });
  it('rejects a message that is not text, and a non-object body', async () => {
    for (const b of ['{"message": 5}', '{"message": ["a"]}', '[]', 'null', '"text"']) expect((await post('/api/chat', b)).status, b).toBe(400);
  });
  it('a question over 600 characters is refused, and one at the limit is accepted', async () => {
    expect((await post('/api/chat', JSON.stringify({ message: 'passport '.repeat(500), lang: 'en' }))).status).toBe(400);
    expect((await post('/api/chat', JSON.stringify({ message: 'p'.repeat(600), lang: 'en' }))).status).toBe(200);
  });
  it('JSON "null" and other non-objects get an answer instead of hanging the connection', async () => {
    for (const p of ['/api/chat', '/api/plain', '/api/feedback', '/api/reports/track', '/api/reports/classify']) expect((await post(p, 'null')).status, p).toBe(400);
  });
  it('unknown routes and wrong methods give 404 and no stack trace', async () => {
    for (const [m, p] of [['GET', '/api/nope'], ['DELETE', '/api/chat'], ['PUT', '/api/reports'], ['GET', '/api/chat']] as const) {
      const r = await fetch(base + p, { method: m }); expect(r.status).toBeGreaterThanOrEqual(404); expect(await r.text()).not.toMatch(/at \w+.*\(.*:\d+:\d+\)|node_modules/);
    }
  });
});

describe('every response carries the security headers', () => {
  it.each(['/', '/api/services', '/api/nope', '/app.js'])('%s', async (p) => {
    const r = await fetch(base + p);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff'); expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(r.headers.get('referrer-policy')).toBeTruthy(); expect(r.headers.get('set-cookie')).toBeNull();
  });
});

describe('the public report endpoints never reveal private ticket details', () => {
  it('the public summary has counts and categories only: no photo, no exact location, no contact', async () => {
    const d = JSON.stringify(await (await fetch(`${base}/api/reports/summary`)).json());
    expect(d).not.toMatch(/"(photo|phone|email|contact|location|lat|lng|lon|latitude|longitude|reporter|id|code)"/i);
  });
  it('tracking a code that does not exist says so without hints', async () => {
    const r = await fetch(`${base}/api/reports/track`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'KR-AAAA-AAAA' }) });
    expect(r.status).toBe(404);
  });
  it('a malformed tracking code is rejected before it reaches the store', async () => {
    for (const code of ['', 'KR-1', "KR-AAAA-AAAA'; DROP TABLE", '../etc/passwd', 'kr-aaaa-aaaa ', 5]) {
      const r = await fetch(`${base}/api/reports/track`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: code }) }); expect([400, 404], String(code)).toContain(r.status);
    }
  });
});
