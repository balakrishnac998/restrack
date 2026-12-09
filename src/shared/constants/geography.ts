import { LanguageVariant } from './enums';

export interface CountryInfo {
  readonly code: string;
  readonly name: string;
  readonly currency: string;
  readonly locale: string;
  readonly spelling: LanguageVariant.EnglishUS | LanguageVariant.EnglishGB;
  readonly aliases: readonly string[];
}

const US = LanguageVariant.EnglishUS;
const GB = LanguageVariant.EnglishGB;

export const COUNTRIES: readonly CountryInfo[] = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    locale: 'en-IN',
    spelling: GB,
    aliases: [
      'india',
      'bengaluru',
      'bangalore',
      'mumbai',
      'pune',
      'hyderabad',
      'chennai',
      'gurugram',
      'gurgaon',
      'noida',
      'new delhi',
      'delhi',
      'kolkata',
      'ahmedabad',
    ],
  },
  {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    locale: 'en-US',
    spelling: US,
    aliases: [
      'united states',
      'usa',
      'u.s.',
      'us',
      'new york',
      'san francisco',
      'seattle',
      'austin',
      'boston',
      'chicago',
      'los angeles',
      'denver',
      'atlanta',
      'bay area',
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    locale: 'en-GB',
    spelling: GB,
    aliases: [
      'united kingdom',
      'uk',
      'england',
      'scotland',
      'wales',
      'london',
      'manchester',
      'edinburgh',
      'cambridge',
      'bristol',
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    locale: 'en-CA',
    spelling: GB,
    aliases: ['canada', 'toronto', 'vancouver', 'montreal', 'ottawa', 'calgary'],
  },
  {
    code: 'IE',
    name: 'Ireland',
    currency: 'EUR',
    locale: 'en-IE',
    spelling: GB,
    aliases: ['ireland', 'dublin', 'cork'],
  },
  {
    code: 'DE',
    name: 'Germany',
    currency: 'EUR',
    locale: 'de-DE',
    spelling: GB,
    aliases: ['germany', 'deutschland', 'berlin', 'munich', 'münchen', 'hamburg', 'frankfurt', 'cologne'],
  },
  {
    code: 'NL',
    name: 'Netherlands',
    currency: 'EUR',
    locale: 'nl-NL',
    spelling: GB,
    aliases: ['netherlands', 'holland', 'amsterdam', 'rotterdam', 'utrecht', 'eindhoven'],
  },
  {
    code: 'FR',
    name: 'France',
    currency: 'EUR',
    locale: 'fr-FR',
    spelling: GB,
    aliases: ['france', 'paris', 'lyon'],
  },
  {
    code: 'ES',
    name: 'Spain',
    currency: 'EUR',
    locale: 'es-ES',
    spelling: GB,
    aliases: ['spain', 'madrid', 'barcelona'],
  },
  {
    code: 'PT',
    name: 'Portugal',
    currency: 'EUR',
    locale: 'pt-PT',
    spelling: GB,
    aliases: ['portugal', 'lisbon', 'porto'],
  },
  {
    code: 'IT',
    name: 'Italy',
    currency: 'EUR',
    locale: 'it-IT',
    spelling: GB,
    aliases: ['italy', 'milan', 'rome'],
  },
  {
    code: 'BE',
    name: 'Belgium',
    currency: 'EUR',
    locale: 'nl-BE',
    spelling: GB,
    aliases: ['belgium', 'brussels', 'antwerp'],
  },
  {
    code: 'AT',
    name: 'Austria',
    currency: 'EUR',
    locale: 'de-AT',
    spelling: GB,
    aliases: ['austria', 'vienna'],
  },
  {
    code: 'FI',
    name: 'Finland',
    currency: 'EUR',
    locale: 'fi-FI',
    spelling: GB,
    aliases: ['finland', 'helsinki'],
  },
  {
    code: 'PL',
    name: 'Poland',
    currency: 'PLN',
    locale: 'pl-PL',
    spelling: GB,
    aliases: ['poland', 'warsaw', 'krakow', 'kraków', 'wroclaw'],
  },
  {
    code: 'SE',
    name: 'Sweden',
    currency: 'SEK',
    locale: 'sv-SE',
    spelling: GB,
    aliases: ['sweden', 'stockholm', 'gothenburg'],
  },
  {
    code: 'DK',
    name: 'Denmark',
    currency: 'DKK',
    locale: 'da-DK',
    spelling: GB,
    aliases: ['denmark', 'copenhagen'],
  },
  { code: 'NO', name: 'Norway', currency: 'NOK', locale: 'nb-NO', spelling: GB, aliases: ['norway', 'oslo'] },
  {
    code: 'CH',
    name: 'Switzerland',
    currency: 'CHF',
    locale: 'de-CH',
    spelling: GB,
    aliases: ['switzerland', 'zurich', 'zürich', 'geneva', 'basel'],
  },
  { code: 'SG', name: 'Singapore', currency: 'SGD', locale: 'en-SG', spelling: GB, aliases: ['singapore'] },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    locale: 'en-AE',
    spelling: GB,
    aliases: ['united arab emirates', 'uae', 'dubai', 'abu dhabi'],
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    currency: 'SAR',
    locale: 'en-SA',
    spelling: GB,
    aliases: ['saudi arabia', 'riyadh', 'jeddah'],
  },
  { code: 'QA', name: 'Qatar', currency: 'QAR', locale: 'en-QA', spelling: GB, aliases: ['qatar', 'doha'] },
  {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    locale: 'en-AU',
    spelling: GB,
    aliases: ['australia', 'sydney', 'melbourne', 'brisbane', 'perth'],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    currency: 'NZD',
    locale: 'en-NZ',
    spelling: GB,
    aliases: ['new zealand', 'auckland', 'wellington'],
  },
  {
    code: 'JP',
    name: 'Japan',
    currency: 'JPY',
    locale: 'ja-JP',
    spelling: US,
    aliases: ['japan', 'tokyo', 'osaka'],
  },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD', locale: 'en-HK', spelling: GB, aliases: ['hong kong'] },
  {
    code: 'MY',
    name: 'Malaysia',
    currency: 'MYR',
    locale: 'en-MY',
    spelling: GB,
    aliases: ['malaysia', 'kuala lumpur'],
  },
  {
    code: 'PH',
    name: 'Philippines',
    currency: 'PHP',
    locale: 'en-PH',
    spelling: US,
    aliases: ['philippines', 'manila'],
  },
  {
    code: 'ID',
    name: 'Indonesia',
    currency: 'IDR',
    locale: 'id-ID',
    spelling: US,
    aliases: ['indonesia', 'jakarta'],
  },
  {
    code: 'IL',
    name: 'Israel',
    currency: 'ILS',
    locale: 'en-IL',
    spelling: US,
    aliases: ['israel', 'tel aviv'],
  },
  {
    code: 'BR',
    name: 'Brazil',
    currency: 'BRL',
    locale: 'pt-BR',
    spelling: US,
    aliases: ['brazil', 'são paulo', 'sao paulo', 'rio de janeiro'],
  },
  {
    code: 'MX',
    name: 'Mexico',
    currency: 'MXN',
    locale: 'es-MX',
    spelling: US,
    aliases: ['mexico', 'mexico city', 'guadalajara'],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    currency: 'ZAR',
    locale: 'en-ZA',
    spelling: GB,
    aliases: ['south africa', 'cape town', 'johannesburg'],
  },
];

export interface DefaultRegion {
  readonly id: string;
  readonly name: string;
  readonly countryCodes: readonly string[];
}

export const DEFAULT_REGIONS: readonly DefaultRegion[] = [
  { id: 'region-india', name: 'India', countryCodes: ['IN'] },
  { id: 'region-us', name: 'United States', countryCodes: ['US'] },
  { id: 'region-uk', name: 'United Kingdom', countryCodes: ['GB'] },
  {
    id: 'region-eu',
    name: 'European Union',
    countryCodes: ['IE', 'DE', 'NL', 'FR', 'ES', 'PT', 'IT', 'BE', 'AT', 'FI', 'PL', 'SE', 'DK'],
  },
  { id: 'region-canada', name: 'Canada', countryCodes: ['CA'] },
  { id: 'region-singapore', name: 'Singapore', countryCodes: ['SG'] },
  { id: 'region-gulf', name: 'Gulf (UAE, Saudi, Qatar)', countryCodes: ['AE', 'SA', 'QA'] },
  { id: 'region-anz', name: 'Australia & New Zealand', countryCodes: ['AU', 'NZ'] },
  { id: 'region-remote-global', name: 'Remote (anywhere)', countryCodes: ['ZZ'] },
];

export const REMOTE_GLOBAL_COUNTRY_CODE = 'ZZ';

export interface AddressFieldLabels {
  readonly state: string;
  readonly postalCode: string;
}

const DEFAULT_ADDRESS_LABELS: AddressFieldLabels = { state: 'State / province', postalCode: 'Postal code' };

const ADDRESS_LABELS_BY_COUNTRY: Readonly<Record<string, AddressFieldLabels>> = {
  US: { state: 'State', postalCode: 'ZIP code' },
  IN: { state: 'State', postalCode: 'PIN code' },
  GB: { state: 'County', postalCode: 'Postcode' },
  IE: { state: 'County', postalCode: 'Eircode' },
  CA: { state: 'Province', postalCode: 'Postal code' },
  AU: { state: 'State / territory', postalCode: 'Postcode' },
  NZ: { state: 'Region', postalCode: 'Postcode' },
  AE: { state: 'Emirate', postalCode: 'PO box' },
};

export const addressLabelsFor = (countryCode: string): AddressFieldLabels =>
  ADDRESS_LABELS_BY_COUNTRY[countryCode] ?? DEFAULT_ADDRESS_LABELS;
