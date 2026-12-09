import { CompBasis, CompPeriod, WorkMode } from '@/shared/constants/enums';
import type { MoneyValue } from '@/shared/types/domain';
import type { PageJobSnapshot } from '@/shared/types/fill';
import { normalizeWhitespace } from '@/shared/utils/text';
import { GeographyResolver } from '../geography/GeographyResolver';
import { companyFromUrl } from './companyFromUrl';

export interface ParsedJob {
  readonly title: string;
  readonly company: string;
  readonly location: string;
  readonly description: string;
  readonly countryCode?: string;
  readonly workMode: WorkMode;
  readonly postedSalary?: MoneyValue;
}

type JsonObject = Record<string, unknown>;

const JOB_POSTING_TYPE = 'JobPosting';
const TELECOMMUTE = 'TELECOMMUTE';
const WORK_MODE_SCAN_CHARS = 2_000;

const PERIOD_BY_UNIT: Readonly<Record<string, CompPeriod>> = {
  YEAR: CompPeriod.Annual,
  MONTH: CompPeriod.Monthly,
  HOUR: CompPeriod.Hourly,
};

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null;
const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];
const asString = (value: unknown): string => (typeof value === 'string' ? value : '');
const asNumber = (value: unknown): number | undefined => {
  const number = typeof value === 'string' ? Number.parseFloat(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
};

const stripHtml = (html: string): string => {
  const withBreaks = html.replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, '\n');
  const text = withBreaks
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
  return text.split('\n').map(normalizeWhitespace).filter(Boolean).join('\n');
};

const isJobPosting = (node: JsonObject): boolean =>
  asArray(node['@type']).some((type) => type === JOB_POSTING_TYPE);

const findJobPosting = (nodes: readonly unknown[]): JsonObject | undefined => {
  const queue = [...nodes];
  while (queue.length > 0) {
    const node = queue.shift();
    if (Array.isArray(node)) queue.push(...node);
    else if (isObject(node)) {
      if (isJobPosting(node)) return node;
      if (node['@graph']) queue.push(...asArray(node['@graph']));
    }
  }
  return undefined;
};

const addressText = (address: unknown): { text: string; country?: string } => {
  if (!isObject(address)) return { text: asString(address) };
  const country = isObject(address.addressCountry)
    ? asString(address.addressCountry.name)
    : asString(address.addressCountry);
  const parts = [asString(address.addressLocality), asString(address.addressRegion), country].filter(Boolean);
  return { text: parts.join(', '), ...(country ? { country } : {}) };
};

const parseSalary = (baseSalary: unknown): MoneyValue | undefined => {
  if (!isObject(baseSalary)) return undefined;
  const currency = asString(baseSalary.currency).toUpperCase();
  const value = isObject(baseSalary.value) ? baseSalary.value : { value: baseSalary.value };
  const min = asNumber(value.minValue) ?? asNumber(value.value);
  if (!currency || min === undefined) return undefined;
  const max = asNumber(value.maxValue);
  const period = PERIOD_BY_UNIT[asString(value.unitText).toUpperCase()] ?? CompPeriod.Annual;
  return { min, ...(max !== undefined ? { max } : {}), currency, period, basis: CompBasis.Base };
};

export class JobPostingParser {
  parse(snapshot: PageJobSnapshot): ParsedJob {
    const posting = findJobPosting(snapshot.jsonLd);
    return posting ? this.fromJsonLd(posting, snapshot) : this.fromDom(snapshot);
  }

  hasStructuredPosting(snapshot: PageJobSnapshot): boolean {
    return findJobPosting(snapshot.jsonLd) !== undefined;
  }

  isComplete(job: ParsedJob): boolean {
    return Boolean(job.title && job.company && job.description);
  }

  private fromJsonLd(posting: JsonObject, snapshot: PageJobSnapshot): ParsedJob {
    const organization = isObject(posting.hiringOrganization) ? posting.hiringOrganization : {};
    const addresses = asArray(posting.jobLocation).map((location) =>
      addressText(isObject(location) ? location.address : location),
    );
    const requirements = asArray(posting.applicantLocationRequirements).map((requirement) =>
      isObject(requirement) ? asString(requirement.name) : asString(requirement),
    );
    const isRemote = asString(posting.jobLocationType).toUpperCase() === TELECOMMUTE;
    const location = [...addresses.map((address) => address.text), ...requirements]
      .filter(Boolean)
      .join(' | ');
    const countryHint = addresses.find((address) => address.country)?.country ?? requirements[0] ?? '';
    const countryCode =
      (countryHint.length === 2 ? countryHint.toUpperCase() : undefined) ??
      GeographyResolver.countryFromText(countryHint || location);
    const workMode = isRemote
      ? WorkMode.Remote
      : GeographyResolver.workModeFromText(`${location} ${asString(posting.title)}`);
    const salary = parseSalary(posting.baseSalary);
    return {
      title: normalizeWhitespace(asString(posting.title)) || this.fromDom(snapshot).title,
      company: asString(organization.name) || companyFromUrl(snapshot.url) || snapshot.ogSiteName,
      location,
      description: stripHtml(asString(posting.description)) || snapshot.text,
      workMode,
      ...(countryCode ? { countryCode } : {}),
      ...(salary ? { postedSalary: salary } : {}),
    };
  }

  private fromDom(snapshot: PageJobSnapshot): ParsedJob {
    const title = snapshot.headings[0] || snapshot.ogTitle || snapshot.title;
    return {
      title: normalizeWhitespace(title),
      company: companyFromUrl(snapshot.url) ?? snapshot.ogSiteName,
      location: '',
      description: snapshot.text,
      workMode: GeographyResolver.workModeFromText(snapshot.text.slice(0, WORK_MODE_SCAN_CHARS)),
    };
  }
}
