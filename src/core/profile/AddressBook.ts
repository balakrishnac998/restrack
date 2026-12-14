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

/** Picks the address for a job: its country, then a region that contains it, then the default. */
export class AddressBook {
  constructor(
    private readonly addresses: readonly Address[],
    private readonly countryCode: string | undefined,
    private readonly jobRegionIds: ReadonlySet<string> = new Set(),
  ) {}

  current(): Address | undefined {
    return (
      this.forCountry() ??
      this.forRegion() ??
      this.addresses.find((address) => address.isDefault) ??
      this.addresses[0]
    );
  }

  forCountry(): Address | undefined {
    return this.countryCode
      ? this.addresses.find((address) => address.countryCode === this.countryCode)
      : undefined;
  }

  private forRegion(): Address | undefined {
    if (this.jobRegionIds.size === 0) return undefined;
    return this.addresses.find((address) => address.regionIds?.some((id) => this.jobRegionIds.has(id)));
  }

  value(key: FactKey): string | undefined {
    const address = this.current();
    const value = address ? VALUE_BY_KEY[key]?.(address)?.trim() : undefined;
    return value || undefined;
  }
}
