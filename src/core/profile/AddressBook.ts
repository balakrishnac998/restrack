import { FactKey } from '@/shared/constants/enums';
import type { Address } from '@/shared/types/domain';
import { GeographyResolver } from '../geography/GeographyResolver';

const LOCATION_SEPARATOR = ', ';

export const addressCountryName = (address: Address): string =>
  GeographyResolver.country(address.countryCode)?.name ?? address.countryCode;

export const addressLocation = (address: Address): string =>
  [address.city, address.state, addressCountryName(address)].filter(Boolean).join(LOCATION_SEPARATOR);

export const addressLines = (address: Address): string[] =>
  [
    address.line1,
    address.line2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(LOCATION_SEPARATOR),
    addressCountryName(address),
  ].filter((line): line is string => Boolean(line));

const VALUE_BY_KEY: Readonly<Partial<Record<FactKey, (address: Address) => string | undefined>>> = {
  [FactKey.AddressLine]: (address) => address.line1,
  [FactKey.AddressLine2]: (address) => address.line2,
  [FactKey.City]: (address) => address.city,
  [FactKey.State]: (address) => address.state,
  [FactKey.PostalCode]: (address) => address.postalCode,
  [FactKey.Phone]: (address) => address.phone,
  [FactKey.Country]: addressCountryName,
  [FactKey.CurrentLocation]: addressLocation,
};

export class AddressBook {
  constructor(
    private readonly addresses: readonly Address[],
    private readonly countryCode: string | undefined,
  ) {}

  current(): Address | undefined {
    const forCountry = this.countryCode
      ? this.addresses.find((address) => address.countryCode === this.countryCode)
      : undefined;
    return forCountry ?? this.addresses.find((address) => address.isDefault) ?? this.addresses[0];
  }

  value(key: FactKey): string | undefined {
    const address = this.current();
    const value = address ? VALUE_BY_KEY[key]?.(address)?.trim() : undefined;
    return value || undefined;
  }
}
