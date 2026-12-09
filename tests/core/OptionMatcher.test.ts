import { describe, expect, it } from 'vitest';
import { OptionMatcher } from '@/core/options/OptionMatcher';

const matcher = new OptionMatcher();

describe('OptionMatcher', () => {
  it('drops placeholder options', () => {
    expect(OptionMatcher.selectable(['Select…', '', 'Yes', 'No'])).toEqual(['Yes', 'No']);
  });

  it('prefers exact matches', () => {
    expect(matcher.match('Canada', ['United States', 'Canada'])).toBe('Canada');
  });

  it('matches yes/no answers by meaning', () => {
    const options = ['Yes, I am authorized to work', 'No, I am not authorized'];
    expect(matcher.match('Yes', options)).toBe(options[0]);
    expect(matcher.match('No', options)).toBe(options[1]);
  });

  it('matches decline-to-answer options', () => {
    const options = ['Male', 'Female', 'I prefer not to say'];
    expect(matcher.match('Decline to self-identify', options)).toBe('I prefer not to say');
  });

  it('matches a single option that contains the value as whole words', () => {
    expect(matcher.match('United Arab Emirates', ['India', 'United Arab Emirates (UAE)'])).toBe(
      'United Arab Emirates (UAE)',
    );
  });

  it('does not guess between similar options', () => {
    expect(matcher.match('Bachelor', ['Bachelor of Arts', 'Bachelor of Science'])).toBeUndefined();
    expect(matcher.match('UAE', ['United Arab Emirates', 'United States'])).toBeUndefined();
    expect(matcher.match('Dubai', ['Dubai Marina', 'Dubai Silicon Oasis'])).toBeUndefined();
  });

  it('returns undefined when nothing is close', () => {
    expect(matcher.match('Kotlin', ['Red', 'Blue'])).toBeUndefined();
  });
});
