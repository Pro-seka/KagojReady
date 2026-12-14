import { describe, expect, it } from 'vitest';
import { redactPii } from '../src/privacy/redact';

const hidden = (s: string) => redactPii(s).text;
describe('personal identifiers are hidden however they are typed', () => {
  it.each([
    ['+8801712345678', 'phone'], ['017 1234 5678', 'phone'], ['01712-345678', 'phone'], ['880 1712 345678', 'phone'], ['০১৭১২৩৪৫৬৭৮', 'phone'],
    ['1234 567 890', 'ID number'], ['1234-5678-90', 'ID number'], ['১২৩৪৫৬৭৮৯০', 'ID number'], ['19901234567890123', 'ID number'], ['1990123456789', 'ID number'],
    ['A01234567', 'passport number'], ['a01234567', 'passport number'], ['AB1234567', 'passport number'],
    ['a.b+c@example.co.uk', 'email'], ['ABC@Example.COM', 'email'],
  ])('%s', (value, label) => {
    const out = hidden(`please check ${value} for me`);
    expect(out).toContain(`[${label} hidden]`); expect(out).not.toContain(value);
  });
  it('hides every one of several identifiers in the same message', () => {
    const r = redactPii('NID 1234567890, passport A01234567, mail x@y.com, phone 01712345678');
    expect(r.text).not.toMatch(/1234567890|A01234567|x@y\.com|01712345678/); expect(r.redactions.map((x) => x.type).sort()).toEqual(['email', 'nid', 'passport', 'phone']);
  });
  it('leaves short numbers, fees, tracking codes and rule ids alone so questions still make sense', () => {
    for (const s of ['it takes 21 days', 'fee 3,450 taka', 'tracking KR-ABCD-EFGH', 'rule RN-010 failed', 'section 12 of 2018']) expect(hidden(s)).toBe(s);
  });
  it('KNOWN LIMIT: names, addresses and dates of birth are not detected (the README says so)', () => {
    expect(hidden('My name is Rahim Uddin, born 12/05/1990, House 5 Road 3 Mirpur')).toBe('My name is Rahim Uddin, born 12/05/1990, House 5 Road 3 Mirpur');
  });
});
