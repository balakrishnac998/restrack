import { describe, expect, it } from 'vitest';
import { LanguageVariant, WorkMode } from '@/shared/constants/enums';
import { GeographyResolver } from '@/core/geography/GeographyResolver';

const resolver = new GeographyResolver([{ id: 'eu', name: 'Europe', countryCodes: ['DE', 'NL'] }]);

describe('GeographyResolver', () => {
  it.each([
    ['Bengaluru, Karnataka, India', 'IN'],
    ['Austin, TX', 'US'],
    ['London, United Kingdom', 'GB'],
    ['Amsterdam, Netherlands', 'NL'],
  ])('detects the country in "%s"', (text, code) => {
    expect(GeographyResolver.countryFromText(text)).toBe(code);
  });

  it('detects work mode', () => {
    expect(GeographyResolver.workModeFromText('Hybrid - 3 days in office')).toBe(WorkMode.Hybrid);
    expect(GeographyResolver.workModeFromText('Remote (US)')).toBe(WorkMode.Remote);
    expect(GeographyResolver.workModeFromText('Berlin')).toBe(WorkMode.Unknown);
  });

  it('resolves country, city and region together', () => {
    expect(resolver.resolve('Berlin, Germany')).toEqual({
      workMode: WorkMode.Unknown,
      countryCode: 'DE',
      city: 'Berlin',
      regionId: 'eu',
    });
  });

  it('lets an explicit country override detection', () => {
    expect(resolver.resolve('Berlin, Germany', '', 'nl').countryCode).toBe('NL');
  });

  it('picks spelling by country', () => {
    expect(GeographyResolver.spellingFor('GB')).toBe(LanguageVariant.EnglishGB);
    expect(GeographyResolver.spellingFor(undefined)).toBe(LanguageVariant.EnglishUS);
  });
});
