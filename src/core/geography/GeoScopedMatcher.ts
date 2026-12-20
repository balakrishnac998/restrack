export interface GeoScoped {
  readonly countryCode: string;
  readonly regionIds?: readonly string[];
}

/** Finds the item for a job's country, otherwise one that covers a region containing that country. */
export class GeoScopedMatcher<T extends GeoScoped> {
  constructor(
    private readonly items: readonly T[],
    private readonly countryCode: string | undefined,
    private readonly jobRegionIds: ReadonlySet<string>,
  ) {}

  best(): T | undefined {
    return this.forCountry() ?? this.forRegion();
  }

  forCountry(): T | undefined {
    return this.countryCode ? this.items.find((item) => item.countryCode === this.countryCode) : undefined;
  }

  private forRegion(): T | undefined {
    if (this.jobRegionIds.size === 0) return undefined;
    return this.items.find((item) => item.regionIds?.some((id) => this.jobRegionIds.has(id)));
  }
}
