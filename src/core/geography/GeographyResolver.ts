import { COUNTRIES, REMOTE_GLOBAL_COUNTRY_CODE, type CountryInfo } from '@/shared/constants/geography';
import { LanguageVariant, WorkMode } from '@/shared/constants/enums';
import type { JobGeography, Region } from '@/shared/types/domain';
import { normalizeText } from '@/shared/utils/text';

const COUNTRY_BY_CODE: ReadonlyMap<string, CountryInfo> = new Map(
  COUNTRIES.map((country) => [country.code, country]),
);

const US_STATE_SUFFIX =
  /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;

const WORK_MODE_PATTERNS: ReadonlyArray<readonly [WorkMode, RegExp]> = [
  [WorkMode.Hybrid, /\bhybrid\b/i],
  [WorkMode.Remote, /\b(remote|work from home|wfh|telecommute|anywhere)\b/i],
  [WorkMode.Onsite, /\b(on-?site|in[- ]office|in person)\b/i],
];

export class GeographyResolver {
  constructor(private readonly regions: readonly Region[]) {}

  static country(code: string | undefined): CountryInfo | undefined {
    return code ? COUNTRY_BY_CODE.get(code.toUpperCase()) : undefined;
  }

  static countryFromText(text: string): string | undefined {
    if (!text.trim()) return undefined;
    if (US_STATE_SUFFIX.test(text)) return 'US';
    const normalized = ` ${normalizeText(text)} `;
    let best: { code: string; length: number } | undefined;
    for (const country of COUNTRIES) {
      for (const alias of [country.name, ...country.aliases]) {
        const needle = ` ${normalizeText(alias)} `;
        if (normalized.includes(needle) && (!best || needle.length > best.length)) {
          best = { code: country.code, length: needle.length };
        }
      }
    }
    return best?.code;
  }

  static workModeFromText(text: string): WorkMode {
    for (const [mode, pattern] of WORK_MODE_PATTERNS) if (pattern.test(text)) return mode;
    return WorkMode.Unknown;
  }

  static regionIdsFor(regions: readonly Region[], countryCode: string | undefined): ReadonlySet<string> {
    if (!countryCode) return new Set();
    const code = countryCode.toUpperCase();
    return new Set(regions.filter((region) => region.countryCodes.includes(code)).map((region) => region.id));
  }

  regionFor(countryCode: string | undefined): Region | undefined {
    if (!countryCode) return undefined;
    return this.regions.find((region) => region.countryCodes.includes(countryCode.toUpperCase()));
  }

  resolve(location: string, extraText = '', explicitCountryCode?: string): JobGeography {
    const workMode = GeographyResolver.workModeFromText(`${location} ${extraText}`);
    const detected = explicitCountryCode?.toUpperCase() ?? GeographyResolver.countryFromText(location);
    const countryCode = detected ?? (workMode === WorkMode.Remote ? REMOTE_GLOBAL_COUNTRY_CODE : undefined);
    const city = location.split(',')[0]?.trim() || undefined;
    const region = this.regionFor(countryCode);
    return {
      workMode,
      ...(countryCode ? { countryCode } : {}),
      ...(city ? { city } : {}),
      ...(region ? { regionId: region.id } : {}),
    };
  }

  static spellingFor(countryCode: string | undefined): LanguageVariant.EnglishUS | LanguageVariant.EnglishGB {
    return GeographyResolver.country(countryCode)?.spelling ?? LanguageVariant.EnglishUS;
  }
}
