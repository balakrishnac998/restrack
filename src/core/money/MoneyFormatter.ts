import { CompBasis, CompPeriod, FieldKind } from '@/shared/constants/enums';
import type { MoneyValue } from '@/shared/types/domain';
import type { FieldDescriptor } from '@/shared/types/fill';
import { COUNTRIES } from '@/shared/constants/geography';

const LAKH = 100_000;
const INDIA_CURRENCY = 'INR';
const NUMBER_PATTERN = /(\d[\d,.]*)\s*(k|lpa|lakhs?|l|million|m)?\b/gi;
const RANGE_JOINER = /^\s*(?:-|–|—|to)\s*[^\d\s]{0,3}\s*$/i;

interface ParsedAmount {
  readonly base: number;
  readonly multiplier: number | undefined;
  readonly start: number;
  readonly end: number;
}

const PERIOD_SUFFIX: Readonly<Record<CompPeriod, string>> = {
  [CompPeriod.Annual]: 'per year',
  [CompPeriod.Monthly]: 'per month',
  [CompPeriod.Hourly]: 'per hour',
};

const BASIS_LABEL: Readonly<Record<CompBasis, string>> = {
  [CompBasis.Base]: 'base',
  [CompBasis.TotalComp]: 'total compensation',
  [CompBasis.CTC]: 'CTC',
};

const MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1_000,
  l: LAKH,
  lakh: LAKH,
  lakhs: LAKH,
  lpa: LAKH,
  m: 1_000_000,
  million: 1_000_000,
};

const DEFAULT_LOCALE = 'en-US';

const localeFor = (currency: string): string =>
  COUNTRIES.find((country) => country.currency === currency)?.locale ?? DEFAULT_LOCALE;

export class MoneyFormatter {
  static formatAmount(amount: number, currency: string): string {
    if (currency === INDIA_CURRENCY && amount >= LAKH) {
      const lakhs = amount / LAKH;
      return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} LPA`;
    }
    return new Intl.NumberFormat(localeFor(currency), {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  }

  static describe(value: MoneyValue): string {
    const range =
      value.max !== undefined && value.max !== value.min
        ? `${MoneyFormatter.formatAmount(value.min, value.currency)} – ${MoneyFormatter.formatAmount(value.max, value.currency)}`
        : MoneyFormatter.formatAmount(value.min, value.currency);
    const period =
      value.currency === INDIA_CURRENCY && value.period === CompPeriod.Annual
        ? ''
        : ` ${PERIOD_SUFFIX[value.period]}`;
    return `${range}${period} (${BASIS_LABEL[value.basis]}, ${value.currency})`;
  }

  static forField(value: MoneyValue, field: FieldDescriptor): string {
    if (field.kind === FieldKind.Number) return String(value.min);
    if (field.options.length > 0) return MoneyFormatter.pickOption(value, field.options) ?? '';
    const text = MoneyFormatter.describe(value);
    return field.maxLength && text.length > field.maxLength ? String(value.min) : text;
  }

  static pickOption(value: MoneyValue, options: readonly string[]): string | undefined {
    const target = value.min;
    let best: { option: string; distance: number } | undefined;
    for (const option of options) {
      const numbers = MoneyFormatter.parseAmounts(option);
      if (numbers.length === 0) continue;
      const low = Math.min(...numbers);
      const high =
        numbers.length > 1 ? Math.max(...numbers) : /\+|above|more|over/i.test(option) ? Infinity : low;
      if (target >= low && target <= high) return option;
      const distance = Math.min(Math.abs(target - low), Math.abs(target - high));
      if (!best || distance < best.distance) best = { option, distance };
    }
    return best?.option;
  }

  static parseAmounts(text: string): number[] {
    const parsed: ParsedAmount[] = [];
    for (const match of text.matchAll(NUMBER_PATTERN)) {
      const base = Number.parseFloat(match[1]?.replace(/,/g, '') ?? '');
      if (Number.isNaN(base)) continue;
      const start = match.index ?? 0;
      parsed.push({
        base,
        multiplier: MULTIPLIERS[(match[2] ?? '').toLowerCase()],
        start,
        end: start + match[0].length,
      });
    }
    for (let index = parsed.length - 2; index >= 0; index -= 1) {
      const current = parsed[index];
      const next = parsed[index + 1];
      if (!current || !next || current.multiplier || !next.multiplier) continue;
      if (RANGE_JOINER.test(text.slice(current.end, next.start)))
        parsed[index] = { ...current, multiplier: next.multiplier };
    }
    return parsed.map((amount) => amount.base * (amount.multiplier ?? 1));
  }
}
