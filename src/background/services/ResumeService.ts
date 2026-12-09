import { ADDRESS_FACT_KEYS } from '@/shared/constants/facts';
import type { Fact } from '@/shared/types/domain';
import { addressFromFacts } from '@/core/profile/addressFromFacts';
import { mergeSkills } from '@/core/skills/skillsFromText';
import { EffortLevel, FactScope } from '@/shared/constants/enums';
import { RESUME_TEXT_MAX_CHARS } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import type { ResumeProposal } from '@/shared/messaging/contracts';
import { newId, now } from '@/shared/utils/ids';
import { truncate } from '@/shared/utils/text';
import { GENERATION_GUARDRAILS } from '@/core/prompts/guardrails';
import { extractResumeTask, ResumeExtractionSchema } from '@/core/prompts/tasks';
import type { ProviderService } from './ProviderService';

const RESUME_PURPOSE = 'resume-import';

export class ResumeService {
  constructor(
    private readonly providers: ProviderService,
    private readonly logger: Logger,
  ) {}

  async extract(text: string, personaId?: string): Promise<ResumeProposal> {
    const { provider } = await this.providers.active();
    const { data } = await provider.completeStructured(
      {
        system: [GENERATION_GUARDRAILS],
        user: extractResumeTask(truncate(text, RESUME_TEXT_MAX_CHARS)),
        effort: EffortLevel.Default,
        purpose: RESUME_PURPOSE,
      },
      ResumeExtractionSchema,
      'resume_profile',
    );
    this.logger.info('Resume extracted', {
      facts: data.facts.length,
      narratives: data.narratives.length,
      skills: data.skills.length,
    });
    const timestamp = now();
    const facts: Fact[] = data.facts
      .filter((fact) => fact.value.trim())
      .map((fact) => ({
        id: newId(),
        key: fact.key,
        value: fact.value.trim(),
        scope: FactScope.Global,
        updatedAt: timestamp,
      }));
    const { address } = addressFromFacts(facts);
    return {
      facts: facts.filter((fact) => !ADDRESS_FACT_KEYS.has(fact.key)),
      ...(address ? { address } : {}),
      narratives: data.narratives.map((narrative) => ({
        id: newId(),
        type: narrative.type,
        title: narrative.title,
        body: narrative.body,
        tags: narrative.tags.map((tag) => tag.toLowerCase()),
        updatedAt: timestamp,
        ...(personaId ? { personaId } : {}),
      })),
      skills: mergeSkills(
        [],
        data.skills
          .filter((skill) => skill.name.trim())
          .map((skill) => ({
            id: newId(),
            name: skill.name.trim(),
            ...(skill.group.trim() ? { group: skill.group.trim() } : {}),
            updatedAt: timestamp,
          })),
      ),
    };
  }
}
