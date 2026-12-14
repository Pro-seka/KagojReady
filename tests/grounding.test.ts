import { describe, expect, it } from 'vitest';
import { numberTokens, ungroundedNumbers } from '../src/assistant/grounding';
import { validateAnswer, type PassageView } from '../src/assistant/answer';

const ps = (snippet: string): PassageView[] => [{ n: 1, id: 'x', title: 'Passport fee', snippet, status: 'official', source: null, service: null } as unknown as PassageView];

describe('numberTokens', () => {
  it('reads whole numbers, decimals and Bangla digits', () => {
    expect(numberTokens('21 days, 3.50 taka, ৩০ দিন')).toEqual(['21', '3.5', '30']);
  });
  it('removes western and lakh grouping, but keeps lists apart', () => {
    expect(numberTokens('3,450 and 1,00,000 and 12,345,678')).toEqual(['3450', '100000', '12345678']);
    expect(numberTokens('documents 10,20,30')).toEqual(['10', '20', '30']);
  });
  it('treats leading zeros and trailing decimal zeros as the same number', () => {
    expect(numberTokens('007 and 5.0')).toEqual(['7', '5']);
  });
});

describe('ungroundedNumbers', () => {
  it('does not accept a number that is only a piece of another number', () => {
    expect(ungroundedNumbers('It takes 2 working days', 'It takes 21 working days')).toEqual(['2']);
    expect(ungroundedNumbers('The fee is 345 taka', 'The fee is 3,450 taka')).toEqual(['345']);
    expect(ungroundedNumbers('The fee is 34,500 taka', 'The fee is 3,450 taka')).toEqual(['34500']);
  });
  it('accepts the same number written differently', () => {
    expect(ungroundedNumbers('The fee is 3450 taka', 'The fee is 3,450 taka')).toEqual([]);
    expect(ungroundedNumbers('It takes 21 days', 'এটি ২১ দিন লাগে')).toEqual([]);
    expect(ungroundedNumbers('A 5 year passport', 'Choose 5 years or 10 years')).toEqual([]);
  });
  it('checks English number words but not "one"', () => {
    expect(ungroundedNumbers('It takes twenty days', 'It takes 15 days')).toEqual(['twenty']);
    expect(ungroundedNumbers('It takes twenty days', 'It takes 20 days')).toEqual([]);
    expect(ungroundedNumbers('It takes twenty days', 'It takes twenty days')).toEqual([]);
    expect(ungroundedNumbers('No one can promise that', 'Timing is not promised')).toEqual([]);
  });
});

describe('validateAnswer uses whole-number grounding on the passages only', () => {
  it('rejects a deadline that is only a fragment of the source number', () => {
    expect(validateAnswer('It takes 2 working days [1].', ps('It takes 21 working days.'), 'how long')).toEqual({ ok: false, reason: 'ungrounded_number' });
  });
  it('accepts a fee written without the thousands comma', () => {
    expect(validateAnswer('The fee is 3450 taka [1].', ps('The fee is 3,450 taka.'), 'fee')).toMatchObject({ ok: true });
  });
  it('does not let a number from the question ground the answer', () => {
    expect(validateAnswer('Yes, it costs 5000 taka [1].', ps('The fee is listed on the mission page.'), 'does it cost 5000 taka')).toEqual({ ok: false, reason: 'ungrounded_number' });
  });
  it('still requires a valid citation', () => {
    expect(validateAnswer('It takes 21 days.', ps('It takes 21 working days.'), 'q')).toEqual({ ok: false, reason: 'no_citation' });
  });
});

import { newCode } from '../src/reports/service';
describe('tracking codes are drawn without modulo bias', () => {
  it('skips random bytes above the largest multiple of the alphabet size', () => {
    // 255 and 250 are skipped (limit is 240); 0..7 map to the first eight letters in order
    const bytes = Buffer.from([255, 250, 0, 1, 2, 3, 4, 5, 6, 7, 255, 255, 255, 255, 255, 255]);
    expect(newCode(() => bytes)).toBe('KR-ABCD-EFGH');
  });
  it('keeps asking for more bytes when too many are skipped', () => {
    let calls = 0; const src = () => { calls++; return calls === 1 ? Buffer.alloc(16, 255) : Buffer.alloc(16, 0); };
    expect(newCode(src)).toBe('KR-AAAA-AAAA'); expect(calls).toBe(2);
  });
});
