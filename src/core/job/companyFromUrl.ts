interface CompanyUrlRule {
  readonly host: RegExp;
  readonly from: 'subdomain' | 'firstPathSegment';
}

const COMPANY_URL_RULES: readonly CompanyUrlRule[] = [
  { host: /(^|\.)greenhouse\.io$/, from: 'firstPathSegment' },
  { host: /(^|\.)lever\.co$/, from: 'firstPathSegment' },
  { host: /(^|\.)ashbyhq\.com$/, from: 'firstPathSegment' },
  { host: /(^|\.)myworkdayjobs\.com$/, from: 'subdomain' },
  { host: /(^|\.)bamboohr\.com$/, from: 'subdomain' },
  { host: /(^|\.)workable\.com$/, from: 'firstPathSegment' },
  { host: /(^|\.)smartrecruiters\.com$/, from: 'firstPathSegment' },
  { host: /(^|\.)jobvite\.com$/, from: 'firstPathSegment' },
  { host: /(^|\.)icims\.com$/, from: 'subdomain' },
];

const GENERIC_SUBDOMAINS = new Set(['www', 'jobs', 'careers', 'boards', 'apply', 'job-boards']);

const prettify = (slug: string): string =>
  slug
    .replace(/^careers?-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();

export const companyFromUrl = (url: string): string | undefined => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const rule = COMPANY_URL_RULES.find((candidate) => candidate.host.test(parsed.hostname));
  if (!rule) return undefined;
  if (rule.from === 'firstPathSegment') {
    const segment = parsed.pathname.split('/').find(Boolean);
    return segment ? prettify(segment) : undefined;
  }
  const subdomain = parsed.hostname.split('.').find((part) => !GENERIC_SUBDOMAINS.has(part));
  return subdomain ? prettify(subdomain.replace(/\.wd\d+$/, '')) : undefined;
};
