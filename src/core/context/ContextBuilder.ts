import { FactCategory, factDefinitionFor } from '@/shared/constants/facts';
import { FactKey } from '@/shared/constants/enums';
import {
  CONTEXT_MAX_JD_CHARS,
  CONTEXT_MAX_NARRATIVES,
  CONTEXT_MAX_PAST_ANSWERS,
  CONTEXT_MAX_SKILLS,
} from '@/shared/constants/limits';
import type { Address, Answer, Fact, JobDetails, Narrative, Region, Skill } from '@/shared/types/domain';
import { tokenize, truncate } from '@/shared/utils/text';
import { MoneyFormatter } from '../money/MoneyFormatter';
import { ScopedFactResolver } from '../profile/ScopedFactResolver';
import { SkillMatcher } from '../skills/SkillMatcher';

export interface ContextFact {
  readonly label: string;
  readonly value: string;
}

export interface SelectedContext {
  readonly facts: readonly ContextFact[];
  readonly narratives: readonly Narrative[];
  readonly skills: readonly Skill[];
  readonly pastAnswers: readonly Answer[];
  readonly job?: JobDetails;
  readonly jobDescription: string;
}

export interface ContextSources {
  readonly facts: readonly Fact[];
  readonly addresses: readonly Address[];
  readonly narratives: readonly Narrative[];
  readonly skills: readonly Skill[];
  readonly regions: readonly Region[];
  readonly pastAnswers: readonly Answer[];
  readonly personaId?: string;
}

const CORE_KEYS: readonly FactKey[] = [
  FactKey.FullName,
  FactKey.CurrentTitle,
  FactKey.CurrentCompany,
  FactKey.TotalExperienceYears,
  FactKey.HighestEducation,
  FactKey.CurrentLocation,
];

const EXCLUDED_CATEGORIES: ReadonlySet<FactCategory> = new Set([FactCategory.Demographics]);

const overlap = (a: ReadonlySet<string>, text: string): number =>
  tokenize(text).reduce((count, token) => count + (a.has(token) ? 1 : 0), 0);

export class ContextBuilder {
  build(query: string, job: JobDetails | undefined, sources: ContextSources): SelectedContext {
    const resolver = new ScopedFactResolver(
      sources.facts,
      sources.regions,
      job?.geography,
      sources.addresses,
    );
    const relevantText = `${query} ${job?.title ?? ''} ${job?.description.slice(0, CONTEXT_MAX_JD_CHARS) ?? ''}`;
    const queryTokens = new Set(tokenize(relevantText));
    return {
      facts: this.selectFacts(query, resolver, sources.facts),
      narratives: this.selectNarratives(queryTokens, sources),
      skills: new SkillMatcher(sources.skills).mentionedIn(relevantText).slice(0, CONTEXT_MAX_SKILLS),
      pastAnswers: sources.pastAnswers.slice(0, CONTEXT_MAX_PAST_ANSWERS),
      ...(job ? { job } : {}),
      jobDescription: job ? truncate(job.description, CONTEXT_MAX_JD_CHARS) : '',
    };
  }

  private selectFacts(query: string, resolver: ScopedFactResolver, facts: readonly Fact[]): ContextFact[] {
    const queryTokens = new Set(tokenize(query));
    const keys = new Set<FactKey>(CORE_KEYS);
    for (const fact of facts) {
      const definition = factDefinitionFor(fact.key);
      if (EXCLUDED_CATEGORIES.has(definition.category)) continue;
      if (overlap(queryTokens, fact.customLabel ?? definition.label) > 0) keys.add(fact.key);
    }
    const selected: ContextFact[] = [];
    for (const key of keys) {
      const resolution = resolver.resolve(key);
      if (resolution.value === undefined) continue;
      const value =
        typeof resolution.value === 'string' ? resolution.value : MoneyFormatter.describe(resolution.value);
      selected.push({ label: resolution.fact?.customLabel ?? factDefinitionFor(key).label, value });
    }
    return selected;
  }

  private selectNarratives(queryTokens: ReadonlySet<string>, sources: ContextSources): Narrative[] {
    return sources.narratives
      .filter((narrative) => !narrative.personaId || narrative.personaId === sources.personaId)
      .map((narrative) => ({
        narrative,
        score: overlap(queryTokens, `${narrative.title} ${narrative.body} ${narrative.tags.join(' ')}`),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, CONTEXT_MAX_NARRATIVES)
      .map(({ narrative }) => narrative);
  }
}
