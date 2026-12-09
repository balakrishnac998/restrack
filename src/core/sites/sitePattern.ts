import type { SiteEntry } from '@/shared/types/domain';

const HTTPS_PREFIX = 'https://';
const URL_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;
const LEADING_WWW = /^www\./;
const HOST_PATTERN =
  /^(?=.{1,253}$)([a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)(\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)+$/;
const SITE_PATTERN = /^(\*|https?):\/\/(\*\.)?([^/*]+)\/\*$/;
const ANY_WEB_SCHEME = '*';
const WEB_SCHEMES: ReadonlySet<string> = new Set(['http', 'https']);

export const hostFromInput = (input: string): string | undefined => {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return undefined;
  try {
    const host = new URL(URL_SCHEME.test(trimmed) ? trimmed : `${HTTPS_PREFIX}${trimmed}`).hostname.replace(
      LEADING_WWW,
      '',
    );
    return HOST_PATTERN.test(host) ? host : undefined;
  } catch {
    return undefined;
  }
};

export const sitePatternForHost = (host: string): string => `${HTTPS_PREFIX}*.${host}/*`;

const parseUrl = (url: string): URL | undefined => {
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
};

export const patternCoversUrl = (pattern: string, url: string): boolean => {
  const match = SITE_PATTERN.exec(pattern);
  const parsed = parseUrl(url);
  if (!match || !parsed) return false;
  const [, scheme, subdomains, host] = match;
  const protocol = parsed.protocol.replace(/:$/, '');
  const schemeMatches = scheme === ANY_WEB_SCHEME ? WEB_SCHEMES.has(protocol) : scheme === protocol;
  const hostMatches =
    parsed.hostname === host || (Boolean(subdomains) && parsed.hostname.endsWith(`.${host ?? ''}`));
  return schemeMatches && hostMatches;
};

export const isUrlEnabled = (sites: readonly SiteEntry[], url: string): boolean =>
  sites.some((site) => site.enabled && patternCoversUrl(site.pattern, url));

/** The entry to enable so Restrack runs on `url`: an existing one covering it, otherwise a new one for its host. */
export const siteEntryForUrl = (sites: readonly SiteEntry[], url: string): SiteEntry | undefined => {
  const existing = sites.find((site) => patternCoversUrl(site.pattern, url));
  if (existing) return existing;
  if (!url.startsWith(HTTPS_PREFIX)) return undefined;
  const host = hostFromInput(url);
  return host
    ? { pattern: sitePatternForHost(host), label: host, enabled: true, isDefault: false }
    : undefined;
};
