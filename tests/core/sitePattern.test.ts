import { describe, expect, it } from 'vitest';
import {
  hostFromInput,
  isUrlEnabled,
  patternCoversUrl,
  siteEntryForUrl,
  sitePatternForHost,
} from '@/core/sites/sitePattern';
import type { SiteEntry } from '@/shared/types/domain';

const ASHBY: SiteEntry = {
  pattern: 'https://*.ashbyhq.com/*',
  label: 'Ashby',
  enabled: true,
  isDefault: true,
};
const ASHBY_JOB_URL = 'https://jobs.ashbyhq.com/example-company/1234abcd?utm_source=LinkedIn';

describe('site patterns', () => {
  it.each([
    ['careers.example.com', 'careers.example.com'],
    ['https://www.example.com/jobs?id=1', 'example.com'],
    ['  JOBS.Example.co.uk ', 'jobs.example.co.uk'],
  ])('reads the host from "%s"', (input, host) => {
    expect(hostFromInput(input)).toBe(host);
  });

  it.each(['', 'not a host', 'localhost', 'http://'])('rejects "%s"', (input) => {
    expect(hostFromInput(input)).toBeUndefined();
  });

  it('builds a pattern covering subdomains', () => {
    expect(sitePatternForHost('example.com')).toBe('https://*.example.com/*');
  });

  it.each([
    [ASHBY.pattern, ASHBY_JOB_URL, true],
    [ASHBY.pattern, 'https://ashbyhq.com/', true],
    [ASHBY.pattern, 'http://jobs.ashbyhq.com/', false],
    [ASHBY.pattern, 'https://evilashbyhq.com/', false],
    [ASHBY.pattern, 'https://ashbyhq.com.evil.io/', false],
    ['https://ashbyhq.com/*', 'https://jobs.ashbyhq.com/', false],
    ['*://*.example.com/*', 'http://example.com/', true],
    ['http://localhost/*', 'http://localhost:5173/form', true],
    [ASHBY.pattern, 'chrome://extensions', false],
  ])('pattern %s covers %s: %s', (pattern, url, expected) => {
    expect(patternCoversUrl(pattern, url)).toBe(expected);
  });

  it('treats a disabled covering site as not enabled', () => {
    expect(isUrlEnabled([ASHBY], ASHBY_JOB_URL)).toBe(true);
    expect(isUrlEnabled([{ ...ASHBY, enabled: false }], ASHBY_JOB_URL)).toBe(false);
  });

  it('reuses an existing covering entry', () => {
    const disabled = { ...ASHBY, enabled: false };
    expect(siteEntryForUrl([disabled], ASHBY_JOB_URL)).toBe(disabled);
  });

  it('proposes a new entry for an unknown https host', () => {
    expect(siteEntryForUrl([ASHBY], 'https://www.careers.example.com/apply/1')).toEqual({
      pattern: 'https://*.careers.example.com/*',
      label: 'careers.example.com',
      enabled: true,
      isDefault: false,
    });
  });

  it.each(['http://careers.example.com/', 'chrome://extensions', 'file:///tmp/form.html'])(
    'proposes nothing for %s',
    (url) => {
      expect(siteEntryForUrl([ASHBY], url)).toBeUndefined();
    },
  );
});
