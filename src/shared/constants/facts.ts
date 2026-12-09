import { FactKey, FactValueKind } from './enums';

export enum FactCategory {
  Identity = 'identity',
  Contact = 'contact',
  Links = 'links',
  Career = 'career',
  Eligibility = 'eligibility',
  Compensation = 'compensation',
  Address = 'address',
  Demographics = 'demographics',
  Custom = 'custom',
}

export interface FactDefinition {
  readonly key: FactKey;
  readonly label: string;
  readonly category: FactCategory;
  readonly valueKind: FactValueKind;
  readonly geographySensitive: boolean;
  readonly neverAiAnswered: boolean;
}

const define = (
  key: FactKey,
  label: string,
  category: FactCategory,
  options: Partial<Pick<FactDefinition, 'valueKind' | 'geographySensitive' | 'neverAiAnswered'>> = {},
): FactDefinition => ({
  key,
  label,
  category,
  valueKind: options.valueKind ?? FactValueKind.Text,
  geographySensitive: options.geographySensitive ?? false,
  neverAiAnswered: options.neverAiAnswered ?? false,
});

export const FACT_DEFINITIONS: readonly FactDefinition[] = [
  define(FactKey.FirstName, 'First name', FactCategory.Identity),
  define(FactKey.LastName, 'Last name', FactCategory.Identity),
  define(FactKey.FullName, 'Full name', FactCategory.Identity),
  define(FactKey.PreferredName, 'Preferred name', FactCategory.Identity),
  define(FactKey.Pronouns, 'Pronouns', FactCategory.Identity, { neverAiAnswered: true }),
  define(FactKey.Email, 'Email', FactCategory.Contact),
  define(FactKey.Phone, 'Phone', FactCategory.Address),
  define(FactKey.AddressLine, 'Address line 1', FactCategory.Address),
  define(FactKey.AddressLine2, 'Address line 2', FactCategory.Address),
  define(FactKey.City, 'City', FactCategory.Address),
  define(FactKey.State, 'State / province', FactCategory.Address),
  define(FactKey.PostalCode, 'Postal code', FactCategory.Address),
  define(FactKey.Country, 'Country of residence', FactCategory.Address),
  define(FactKey.CurrentLocation, 'Current location', FactCategory.Address),
  define(FactKey.LinkedInUrl, 'LinkedIn URL', FactCategory.Links),
  define(FactKey.GitHubUrl, 'GitHub URL', FactCategory.Links),
  define(FactKey.PortfolioUrl, 'Portfolio URL', FactCategory.Links),
  define(FactKey.WebsiteUrl, 'Website', FactCategory.Links),
  define(FactKey.CurrentCompany, 'Current company', FactCategory.Career),
  define(FactKey.CurrentTitle, 'Current title', FactCategory.Career),
  define(FactKey.TotalExperienceYears, 'Total experience (years)', FactCategory.Career),
  define(FactKey.HighestEducation, 'Highest education', FactCategory.Career),
  define(FactKey.University, 'University', FactCategory.Career),
  define(FactKey.GraduationYear, 'Graduation year', FactCategory.Career),
  define(FactKey.WorkAuthorization, 'Work authorization', FactCategory.Eligibility, {
    geographySensitive: true,
    neverAiAnswered: true,
  }),
  define(FactKey.RequiresSponsorship, 'Requires visa sponsorship', FactCategory.Eligibility, {
    geographySensitive: true,
    neverAiAnswered: true,
  }),
  define(FactKey.WillingToRelocate, 'Willing to relocate', FactCategory.Eligibility, {
    geographySensitive: true,
  }),
  define(FactKey.NoticePeriod, 'Notice period', FactCategory.Eligibility, { geographySensitive: true }),
  define(FactKey.EarliestStartDate, 'Earliest start date', FactCategory.Eligibility),
  define(FactKey.PreferredWorkMode, 'Preferred work mode', FactCategory.Eligibility, {
    geographySensitive: true,
  }),
  define(FactKey.ExpectedCompensation, 'Expected compensation', FactCategory.Compensation, {
    valueKind: FactValueKind.Money,
    geographySensitive: true,
    neverAiAnswered: true,
  }),
  define(FactKey.CurrentCompensation, 'Current compensation', FactCategory.Compensation, {
    valueKind: FactValueKind.Money,
    geographySensitive: true,
    neverAiAnswered: true,
  }),
  define(FactKey.Gender, 'Gender', FactCategory.Demographics, { neverAiAnswered: true }),
  define(FactKey.Ethnicity, 'Race / ethnicity', FactCategory.Demographics, { neverAiAnswered: true }),
  define(FactKey.VeteranStatus, 'Veteran status', FactCategory.Demographics, { neverAiAnswered: true }),
  define(FactKey.DisabilityStatus, 'Disability status', FactCategory.Demographics, { neverAiAnswered: true }),
];

export const FACT_DEFINITION_BY_KEY: ReadonlyMap<FactKey, FactDefinition> = new Map(
  FACT_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export const CUSTOM_FACT_DEFINITION: FactDefinition = define(FactKey.Custom, 'Custom', FactCategory.Custom);

export const factDefinitionFor = (key: FactKey): FactDefinition =>
  FACT_DEFINITION_BY_KEY.get(key) ?? CUSTOM_FACT_DEFINITION;

export const ADDRESS_FACT_KEYS: ReadonlySet<FactKey> = new Set(
  FACT_DEFINITIONS.filter((definition) => definition.category === FactCategory.Address).map(
    (definition) => definition.key,
  ),
);
