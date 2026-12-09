import { describe, expect, it } from 'vitest';
import { CompBasis, CompPeriod, FieldKind } from '@/shared/constants/enums';
import type { MoneyValue } from '@/shared/types/domain';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { field } from '../fixtures';

const inr: MoneyValue = { min: 3_500_000, currency: 'INR', period: CompPeriod.Annual, basis: CompBasis.CTC };
const usd: MoneyValue = {
  min: 150_000,
  max: 170_000,
  currency: 'USD',
  period: CompPeriod.Annual,
  basis: CompBasis.Base,
};

describe('MoneyFormatter', () => {
  it('formats Indian salaries in LPA', () => {
    expect(MoneyFormatter.formatAmount(3_500_000, 'INR')).toBe('35 LPA');
    expect(MoneyFormatter.describe(inr)).toBe('35 LPA (CTC, INR)');
  });

  it('describes ranges with period and basis', () => {
    expect(MoneyFormatter.describe(usd)).toBe('$150,000 – $170,000 per year (base, USD)');
  });

  it('parses amounts with suffixes', () => {
    expect(MoneyFormatter.parseAmounts('$120k - $140k')).toEqual([120_000, 140_000]);
    expect(MoneyFormatter.parseAmounts('12 LPA')).toEqual([1_200_000]);
    expect(MoneyFormatter.parseAmounts('1,20,000 per month')).toEqual([120_000]);
  });

  it('applies a trailing unit to every number in a range', () => {
    expect(MoneyFormatter.parseAmounts('30-40 LPA')).toEqual([3_000_000, 4_000_000]);
    expect(MoneyFormatter.parseAmounts('100 to 150k')).toEqual([100_000, 150_000]);
  });

  it('does not read words such as "monthly" as a million suffix', () => {
    expect(MoneyFormatter.parseAmounts('5000 monthly')).toEqual([5000]);
  });

  it('picks the dropdown bucket containing the amount', () => {
    expect(MoneyFormatter.pickOption(inr, ['10-20 LPA', '30-40 LPA', '40 LPA+'])).toBe('30-40 LPA');
    expect(MoneyFormatter.pickOption(usd, ['$100k-$140k', '$140k-$160k', '$160k+'])).toBe('$140k-$160k');
  });

  it('writes a plain number into numeric inputs', () => {
    expect(MoneyFormatter.forField(usd, field({ kind: FieldKind.Number }))).toBe('150000');
  });
});
