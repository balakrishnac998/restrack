const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const RANGE = new RegExp(`${NUMBER}\\s*(?:-|–|to)\\s*${NUMBER}`);
const AT_LEAST = new RegExp(`${NUMBER}\\s*\\+|(?:more than|over|above|at least)\\s*${NUMBER}`);
const BELOW = new RegExp(`(?:less than|under|below|fewer than|<)\\s*${NUMBER}`);
const SINGLE = new RegExp(NUMBER);
const NO_EXPERIENCE = /\b(none|no experience|never)\b/;

interface Bounds {
  readonly min: number;
  readonly max: number;
}

const boundsOf = (option: string): Bounds | undefined => {
  const text = option.toLowerCase();
  const range = RANGE.exec(text);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const atLeast = AT_LEAST.exec(text);
  if (atLeast) return { min: Number(atLeast[1] ?? atLeast[2]), max: Infinity };
  const below = BELOW.exec(text);
  if (below) return { min: 0, max: Number(below[1]) };
  if (NO_EXPERIENCE.test(text)) return { min: 0, max: 0 };
  const single = SINGLE.exec(text);
  if (single) return { min: Number(single[1]), max: Number(single[1]) };
  return undefined;
};

interface Candidate {
  readonly option: string;
  readonly bounds: Bounds;
}

export class NumericOptionMatcher {
  match(value: number, options: readonly string[]): string | undefined {
    const candidates = options.flatMap((option): Candidate[] => {
      const bounds = boundsOf(option);
      return bounds ? [{ option, bounds }] : [];
    });
    const halfOpen = candidates.find(({ bounds }) => value >= bounds.min && value < bounds.max);
    const closed = candidates.find(({ bounds }) => value >= bounds.min && value <= bounds.max);
    return (halfOpen ?? closed)?.option;
  }
}
