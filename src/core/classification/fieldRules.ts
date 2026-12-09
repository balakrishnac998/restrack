import { FactKey } from '@/shared/constants/enums';

export interface FieldRule {
  readonly key: FactKey;
  readonly autocomplete?: readonly string[];
  readonly pattern: RegExp;
}

export const FACT_RULES: readonly FieldRule[] = [
  { key: FactKey.LinkedInUrl, pattern: /linked\s?in/ },
  { key: FactKey.GitHubUrl, pattern: /git\s?hub/ },
  { key: FactKey.PortfolioUrl, pattern: /portfolio/ },
  {
    key: FactKey.WebsiteUrl,
    autocomplete: ['url'],
    pattern: /\b(website|personal site|blog|homepage|other url)\b/,
  },
  { key: FactKey.Email, autocomplete: ['email'], pattern: /\be-?mail\b/ },
  {
    key: FactKey.Phone,
    autocomplete: ['tel', 'tel-national'],
    pattern: /\b(phone|mobile|cell|telephone|contact number)\b/,
  },
  { key: FactKey.FirstName, autocomplete: ['given-name'], pattern: /\b(first|given|fore)\s?name\b/ },
  {
    key: FactKey.LastName,
    autocomplete: ['family-name'],
    pattern: /\b(last|family|sur)\s?name\b|\bsurname\b/,
  },
  { key: FactKey.PreferredName, autocomplete: ['nickname'], pattern: /\b(preferred|nick)\s?name\b/ },
  {
    key: FactKey.FullName,
    autocomplete: ['name'],
    pattern: /^(full\s|legal\s|your\s)?name\b|\bfull name\b|\blegal name\b/,
  },
  { key: FactKey.Pronouns, pattern: /\bpronouns?\b/ },
  {
    key: FactKey.PostalCode,
    autocomplete: ['postal-code'],
    pattern: /\b(zip|postal|post)\s?code\b|\bpin\s?code\b/,
  },
  {
    key: FactKey.AddressLine2,
    autocomplete: ['address-line2'],
    pattern: /\baddress line 2\b|\baddress 2\b|\b(apartment|apt|suite|flat)\b/,
  },
  {
    key: FactKey.AddressLine,
    autocomplete: ['street-address', 'address-line1'],
    pattern: /\b(street|address line|address)\b/,
  },
  { key: FactKey.City, autocomplete: ['address-level2'], pattern: /\bcity\b|\btown\b/ },
  { key: FactKey.State, autocomplete: ['address-level1'], pattern: /\b(state|province|county|region)\b/ },
  {
    key: FactKey.CurrentLocation,
    pattern: /\b(current|present)\s(location|city)\b|\bwhere are you (located|based)\b|^location$/,
  },
  {
    key: FactKey.Country,
    autocomplete: ['country', 'country-name'],
    pattern: /^country\b|\bcountry of residence\b/,
  },
  {
    key: FactKey.CurrentCompany,
    autocomplete: ['organization'],
    pattern: /\b(current|present|most recent)\s(company|employer)\b|^company$/,
  },
  {
    key: FactKey.CurrentTitle,
    autocomplete: ['organization-title'],
    pattern: /\b(current|present|most recent)\s(title|role|position|designation)\b/,
  },
  { key: FactKey.TotalExperienceYears, pattern: /\b(years|yrs)\b.*\bexperience\b|\btotal experience\b/ },
  { key: FactKey.HighestEducation, pattern: /\b(highest|level of)\s(education|degree|qualification)\b/ },
  { key: FactKey.University, pattern: /\b(university|college|school|institution)\b/ },
  { key: FactKey.GraduationYear, pattern: /\bgraduation\b.*\b(year|date)\b/ },
  {
    key: FactKey.RequiresSponsorship,
    pattern: /\bsponsor(ship)?\b|\bvisa\b.*\b(require|need)\b|\b(require|need)\b.*\bvisa\b/,
  },
  {
    key: FactKey.WorkAuthorization,
    pattern:
      /\b(authori[sz]ed|eligible|legally|right)\b.*\bwork\b|\bwork (authori[sz]ation|permit|eligibility)\b/,
  },
  { key: FactKey.WillingToRelocate, pattern: /\brelocat/ },
  { key: FactKey.NoticePeriod, pattern: /\bnotice period\b|\bnotice\b.*\b(days|weeks)\b/ },
  {
    key: FactKey.EarliestStartDate,
    pattern: /\b(earliest|available|availability)\b.*\bstart\b|\bstart date\b|\bwhen can you (start|join)\b/,
  },
  { key: FactKey.CurrentCompensation, pattern: /\b(current|present)\b.*\b(salary|ctc|compensation|pay)\b/ },
  {
    key: FactKey.ExpectedCompensation,
    pattern:
      /\b(expected|desired|expectation|target)\b.*\b(salary|ctc|compensation|pay)\b|\bsalary (expectation|requirement)s?\b/,
  },
  {
    key: FactKey.PreferredWorkMode,
    pattern:
      /\b(remote|hybrid|on-?site)\b.*\b(prefer|preference|open)\b|\bwork (mode|arrangement|setting) preference\b/,
  },
  { key: FactKey.Gender, autocomplete: ['sex'], pattern: /\bgender\b|\bsex\b/ },
  { key: FactKey.Ethnicity, pattern: /\b(race|ethnicity|ethnic|hispanic|latino)\b/ },
  { key: FactKey.VeteranStatus, pattern: /\bveteran\b|\bmilitary\b/ },
  { key: FactKey.DisabilityStatus, pattern: /\bdisabilit/ },
];

export const RESUME_FILE_PATTERN = /\b(resume|résumé|cv|curriculum)\b/;
export const COVER_LETTER_PATTERN = /\bcover\s?letter\b/;
export const CONSENT_PATTERN =
  /\b(i agree|i accept|i consent|i acknowledge|i certify|i confirm|terms|privacy policy|consent to|data processing)\b/;
export const SKIP_PATTERN = /\b(captcha|recaptcha|honeypot|do not fill|leave (this )?blank|search)\b/;

export const QUESTION_MIN_WORDS = 5;

export const LONG_QUESTION_FACT_KEYS: ReadonlySet<FactKey> = new Set([
  FactKey.RequiresSponsorship,
  FactKey.WorkAuthorization,
  FactKey.WillingToRelocate,
  FactKey.NoticePeriod,
  FactKey.EarliestStartDate,
  FactKey.CurrentCompensation,
  FactKey.ExpectedCompensation,
  FactKey.PreferredWorkMode,
  FactKey.TotalExperienceYears,
  FactKey.CurrentLocation,
  FactKey.Gender,
  FactKey.Ethnicity,
  FactKey.VeteranStatus,
  FactKey.DisabilityStatus,
  FactKey.LinkedInUrl,
  FactKey.GitHubUrl,
  FactKey.PortfolioUrl,
]);
