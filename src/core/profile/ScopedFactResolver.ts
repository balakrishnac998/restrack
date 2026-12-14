import { FactKey, FactScope } from '@/shared/constants/enums';
import { ADDRESS_FACT_KEYS, factDefinitionFor } from '@/shared/constants/facts';
import type { Address, Fact, FactValue, JobGeography, Region } from '@/shared/types/domain';
import { GeographyResolver } from '../geography/GeographyResolver';
import { AddressBook } from './AddressBook';

export interface FactResolution {
  readonly value?: FactValue;
  readonly fact?: Fact;
  readonly missingForGeography: boolean;
  readonly blankInAddress?: boolean;
}

const MISSING: FactResolution = { missingForGeography: false };

export class ScopedFactResolver {
  private readonly addressBook: AddressBook;
  private readonly jobRegionIds: ReadonlySet<string>;

  constructor(
    private readonly facts: readonly Fact[],
    private readonly regions: readonly Region[],
    private readonly geography: JobGeography | undefined,
    addresses: readonly Address[],
  ) {
    this.jobRegionIds = GeographyResolver.regionIdsFor(regions, geography?.countryCode);
    this.addressBook = new AddressBook(addresses, geography?.countryCode, this.jobRegionIds);
  }

  resolve(key: FactKey, customLabel?: string): FactResolution {
    if (ADDRESS_FACT_KEYS.has(key)) return this.fromAddress(key);
    const candidates = this.facts.filter(
      (fact) => fact.key === key && (key !== FactKey.Custom || fact.customLabel === customLabel),
    );
    const scoped = this.mostSpecific(candidates);
    if (scoped) return { value: scoped.value, fact: scoped, missingForGeography: false };

    const countryKnown = Boolean(this.geography?.countryCode);
    if (factDefinitionFor(key).geographySensitive && countryKnown) return { missingForGeography: true };

    const global = candidates.find((fact) => fact.scope === FactScope.Global);
    if (global) return { value: global.value, fact: global, missingForGeography: false };
    return this.derive(key);
  }

  private mostSpecific(candidates: readonly Fact[]): Fact | undefined {
    const countryCode = this.geography?.countryCode;
    if (!countryCode) return undefined;
    const byCountry = candidates.find(
      (fact) => fact.scope === FactScope.Country && fact.scopeRef === countryCode,
    );
    if (byCountry) return byCountry;
    return candidates.find(
      (fact) =>
        fact.scope === FactScope.Region &&
        fact.scopeRef !== undefined &&
        this.jobRegionIds.has(fact.scopeRef),
    );
  }

  private fromAddress(key: FactKey): FactResolution {
    const value = this.addressBook.value(key);
    if (value !== undefined) return { value, missingForGeography: false };
    return { missingForGeography: false, blankInAddress: this.addressBook.current() !== undefined };
  }

  private derive(key: FactKey): FactResolution {
    if (key !== FactKey.FullName) return MISSING;
    const first = this.resolve(FactKey.FirstName).value;
    const last = this.resolve(FactKey.LastName).value;
    if (typeof first !== 'string' || typeof last !== 'string') return MISSING;
    return { value: `${first} ${last}`.trim(), missingForGeography: false };
  }
}
