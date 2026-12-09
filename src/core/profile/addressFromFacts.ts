import { FactKey, FactScope } from '@/shared/constants/enums';
import { ADDRESS_FACT_KEYS } from '@/shared/constants/facts';
import type { Address, Fact } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import { GeographyResolver } from '../geography/GeographyResolver';

export const DEFAULT_ADDRESS_LABEL = 'Home';

export interface AddressFromFacts {
  readonly address?: Address;
  readonly addressFactIds: readonly string[];
}

const LOCATION_SEPARATOR = ',';

const textOf = (facts: readonly Fact[], key: FactKey): string | undefined => {
  const candidates = facts.filter((fact) => fact.key === key && typeof fact.value === 'string');
  const chosen = candidates.find((fact) => fact.scope === FactScope.Global) ?? candidates[0];
  const value = typeof chosen?.value === 'string' ? chosen.value.trim() : '';
  return value || undefined;
};

const countryCodeFrom = (facts: readonly Fact[]): string | undefined => {
  for (const key of [FactKey.Country, FactKey.CurrentLocation, FactKey.City]) {
    const text = textOf(facts, key);
    const code = text ? GeographyResolver.countryFromText(text) : undefined;
    if (code) return code;
  }
  return facts.find((fact) => ADDRESS_FACT_KEYS.has(fact.key) && fact.scope === FactScope.Country)?.scopeRef;
};

export const addressFromFacts = (facts: readonly Fact[]): AddressFromFacts => {
  const addressFacts = facts.filter((fact) => ADDRESS_FACT_KEYS.has(fact.key));
  const countryCode = countryCodeFrom(addressFacts);
  if (addressFacts.length === 0) return { addressFactIds: [] };

  const line2 = textOf(addressFacts, FactKey.AddressLine2);
  const state = textOf(addressFacts, FactKey.State);
  const postalCode = textOf(addressFacts, FactKey.PostalCode);
  const phone = textOf(addressFacts, FactKey.Phone);
  const city =
    textOf(addressFacts, FactKey.City) ??
    textOf(addressFacts, FactKey.CurrentLocation)?.split(LOCATION_SEPARATOR)[0]?.trim() ??
    '';
  return {
    address: {
      id: newId(),
      label: DEFAULT_ADDRESS_LABEL,
      countryCode: countryCode?.toUpperCase() ?? '',
      line1: textOf(addressFacts, FactKey.AddressLine) ?? '',
      city,
      isDefault: true,
      updatedAt: now(),
      ...(line2 ? { line2 } : {}),
      ...(state ? { state } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(phone ? { phone } : {}),
    },
    addressFactIds: addressFacts.map((fact) => fact.id),
  };
};
