import { describe, expect, it } from 'vitest';
import { FactKey, FactScope, WorkMode } from '@/shared/constants/enums';
import type { Address, Fact, Region } from '@/shared/types/domain';
import { ScopedFactResolver } from '@/core/profile/ScopedFactResolver';

const fact = (key: FactKey, value: string, scope: FactScope, scopeRef?: string): Fact => ({
  id: `${key}-${scope}-${scopeRef ?? 'all'}`,
  key,
  value,
  scope,
  updatedAt: 0,
  ...(scopeRef ? { scopeRef } : {}),
});

const europe: Region = { id: 'eu', name: 'Europe', countryCodes: ['DE', 'FR'] };

const facts: Fact[] = [
  fact(FactKey.Email, 'me@example.com', FactScope.Global),
  fact(FactKey.WorkAuthorization, 'Citizen', FactScope.Country, 'IN'),
  fact(FactKey.WorkAuthorization, 'Needs Blue Card', FactScope.Region, 'eu'),
  fact(FactKey.WorkAuthorization, 'Depends on country', FactScope.Global),
];

const home: Address = {
  id: 'home',
  label: 'Home',
  countryCode: 'IN',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  postalCode: '560001',
  phone: '+91 98450 00000',
  isDefault: true,
  updatedAt: 0,
};

const us: Address = {
  id: 'us',
  label: 'US',
  countryCode: 'US',
  line1: '500 Market St',
  line2: 'Apt 4',
  city: 'San Francisco',
  state: 'CA',
  postalCode: '94105',
  phone: '+1 415 555 0100',
  isDefault: false,
  updatedAt: 0,
};

const resolverFor = (countryCode?: string, addresses: readonly Address[] = [home, us]) =>
  new ScopedFactResolver(
    facts,
    [europe],
    { workMode: WorkMode.Onsite, ...(countryCode ? { countryCode } : {}) },
    addresses,
  );

describe('ScopedFactResolver', () => {
  it('prefers the country value', () => {
    expect(resolverFor('IN').resolve(FactKey.WorkAuthorization).value).toBe('Citizen');
  });

  it('falls back to the region value', () => {
    expect(resolverFor('DE').resolve(FactKey.WorkAuthorization).value).toBe('Needs Blue Card');
  });

  it('never uses the global value for geography-sensitive keys when the country is known', () => {
    const resolution = resolverFor('US').resolve(FactKey.WorkAuthorization);
    expect(resolution.value).toBeUndefined();
    expect(resolution.missingForGeography).toBe(true);
  });

  it('uses the global value when the country is unknown', () => {
    expect(resolverFor().resolve(FactKey.WorkAuthorization).value).toBe('Depends on country');
  });

  it('uses global values for ordinary keys everywhere', () => {
    expect(resolverFor('US').resolve(FactKey.Email).value).toBe('me@example.com');
  });

  it('fills the whole address from the job country when one is saved', () => {
    const resolver = resolverFor('US');
    expect(resolver.resolve(FactKey.AddressLine).value).toBe('500 Market St');
    expect(resolver.resolve(FactKey.AddressLine2).value).toBe('Apt 4');
    expect(resolver.resolve(FactKey.Phone).value).toBe('+1 415 555 0100');
    expect(resolver.resolve(FactKey.Country).value).toBe('United States');
  });

  it('falls back to the default address for other countries', () => {
    const resolver = resolverFor('DE');
    expect(resolver.resolve(FactKey.City).value).toBe('Bengaluru');
    expect(resolver.resolve(FactKey.CurrentLocation).value).toBe('Bengaluru, Karnataka, India');
    expect(resolver.resolve(FactKey.Phone).value).toBe('+91 98450 00000');
  });

  it('uses an address that covers the job region before the default address', () => {
    const resolver = resolverFor('FR', [home, { ...us, regionIds: [europe.id] }]);
    expect(resolver.resolve(FactKey.City).value).toBe('San Francisco');
    expect(resolver.resolve(FactKey.CurrentLocation).value).toBe('San Francisco, CA, United States');
    expect(resolver.resolve(FactKey.Phone).value).toBe('+1 415 555 0100');
  });

  it('prefers the job country address over one that covers its region', () => {
    const resolver = new ScopedFactResolver(
      facts,
      [{ id: 'asia', name: 'Asia', countryCodes: ['IN'] }],
      { workMode: WorkMode.Onsite, countryCode: 'IN' },
      [{ ...us, regionIds: ['asia'] }, home],
    );
    expect(resolver.resolve(FactKey.City).value).toBe('Bengaluru');
  });

  it('ignores region addresses for countries outside those regions', () => {
    const resolver = resolverFor('GB', [home, { ...us, regionIds: [europe.id] }]);
    expect(resolver.resolve(FactKey.City).value).toBe('Bengaluru');
  });

  it('marks empty parts of an existing address as blank rather than missing', () => {
    const resolution = resolverFor('IN').resolve(FactKey.AddressLine2);
    expect(resolution.value).toBeUndefined();
    expect(resolution.blankInAddress).toBe(true);
  });

  it('reports address fields as missing when no address is saved', () => {
    const resolution = resolverFor('US', []).resolve(FactKey.City);
    expect(resolution.value).toBeUndefined();
    expect(resolution.blankInAddress).toBe(false);
  });
});
