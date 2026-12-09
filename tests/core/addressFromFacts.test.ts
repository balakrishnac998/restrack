import { describe, expect, it } from 'vitest';
import { FactKey, FactScope } from '@/shared/constants/enums';
import type { Fact } from '@/shared/types/domain';
import { addressFromFacts } from '@/core/profile/addressFromFacts';

const fact = (key: FactKey, value: string, scope = FactScope.Global, scopeRef?: string): Fact => ({
  id: key,
  key,
  value,
  scope,
  updatedAt: 0,
  ...(scopeRef ? { scopeRef } : {}),
});

describe('addressFromFacts', () => {
  it('combines separate address facts into one default address', () => {
    const { address, addressFactIds } = addressFromFacts([
      fact(FactKey.AddressLine, '221B Baker Street'),
      fact(FactKey.City, 'London'),
      fact(FactKey.PostalCode, 'NW1 6XE'),
      fact(FactKey.Country, 'United Kingdom'),
      fact(FactKey.Phone, '+44 20 7946 0000'),
      fact(FactKey.Email, 'me@example.com'),
    ]);
    expect(address).toMatchObject({
      countryCode: 'GB',
      line1: '221B Baker Street',
      city: 'London',
      postalCode: 'NW1 6XE',
      phone: '+44 20 7946 0000',
      isDefault: true,
    });
    expect(addressFactIds).not.toContain(FactKey.Email);
    expect(addressFactIds).toHaveLength(5);
  });

  it('takes the city and country from a current-location fact', () => {
    const { address } = addressFromFacts([fact(FactKey.CurrentLocation, 'Pune, India')]);
    expect(address).toMatchObject({ countryCode: 'IN', city: 'Pune' });
  });

  it('leaves the country empty when it cannot be worked out', () => {
    expect(addressFromFacts([fact(FactKey.Phone, '555-0100')]).address?.countryCode).toBe('');
  });

  it('returns nothing when there are no address facts', () => {
    expect(addressFromFacts([fact(FactKey.Email, 'me@example.com')]).address).toBeUndefined();
  });
});
