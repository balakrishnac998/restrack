import { z } from 'zod';
import { ApplicationStatus, JobSource, ToolEffect } from '@/shared/constants/enums';
import { factDefinitionFor } from '@/shared/constants/facts';
import { AGENT_SEARCH_RESULT_LIMIT } from '@/shared/constants/limits';
import { AppError, ErrorCode } from '@/shared/errors';
import type { Skill } from '@/shared/types/domain';
import { tokenize } from '@/shared/utils/text';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { addressLines } from '@/core/profile/AddressBook';
import type { ApplicationService } from '../../services/ApplicationService';
import type { FillService } from '../../services/FillService';
import type { ProfileService } from '../../services/ProfileService';
import type { QuestionMemoryService } from '../../services/QuestionMemoryService';
import { AgentTool, type ToolContext } from '../AgentTool';

export const encodeFieldRef = (frameId: number, fieldId: string): string => `${frameId}:${fieldId}`;

export const requireTab = (context: ToolContext): number => {
  if (context.tabId === undefined)
    throw new AppError(ErrorCode.ContentScriptUnavailable, 'No job page is open in this tab');
  return context.tabId;
};

const describeSkillForAgent = (skill: Skill): string =>
  `${skill.name}${skill.years !== undefined ? ` (${skill.years}y)` : ''}`;

const QuerySchema = z.strictObject({ query: z.string().describe('Words to search for') });
type Query = z.infer<typeof QuerySchema>;

export class SearchProfileTool extends AgentTool<Query> {
  readonly name = 'search_profile';
  readonly description =
    "Search the applicant's saved facts (with their scope) and experience/project narratives. Always lists their saved addresses and skills.";
  readonly effect = ToolEffect.Read;
  readonly schema = QuerySchema;

  constructor(private readonly profile: ProfileService) {
    super();
  }

  async execute({ query }: Query): Promise<string> {
    const snapshot = await this.profile.snapshot();
    const tokens = new Set(tokenize(query));
    const score = (text: string) => tokenize(text).filter((token) => tokens.has(token)).length;
    const facts = snapshot.facts.map((fact) => {
      const label = fact.customLabel ?? factDefinitionFor(fact.key).label;
      const value = typeof fact.value === 'string' ? fact.value : MoneyFormatter.describe(fact.value);
      return {
        line: `- [fact id=${fact.id}] ${label} (${fact.scope}${fact.scopeRef ? `:${fact.scopeRef}` : ''}): ${value}`,
        score: score(`${label} ${value}`),
      };
    });
    const narratives = snapshot.narratives.map((narrative) => ({
      line: `- [narrative id=${narrative.id}] ${narrative.title} (${narrative.type}): ${narrative.body}`,
      score: score(`${narrative.title} ${narrative.body} ${narrative.tags.join(' ')}`),
    }));
    const ranked = [...facts, ...narratives]
      .sort((a, b) => b.score - a.score)
      .slice(0, AGENT_SEARCH_RESULT_LIMIT * 2);
    const regions = snapshot.regions.map(
      (region) => `${region.id} = ${region.name} [${region.countryCodes.join(', ')}]`,
    );
    const addresses = snapshot.addresses.map(
      (address) =>
        `- ${address.countryCode}${address.isDefault ? ' (default)' : ''}: ${addressLines(address).join(', ')}${address.phone ? `; phone ${address.phone}` : ''}`,
    );
    return [
      ranked.map((item) => item.line).join('\n') || 'No profile entries yet.',
      '',
      'Addresses:',
      ...(addresses.length > 0 ? addresses : ['- none saved']),
      '',
      'Skills:',
      snapshot.skills.map(describeSkillForAgent).join('; ') || '- none saved',
      '',
      'Regions:',
      ...regions,
    ].join('\n');
  }
}

export class SearchAnswersTool extends AgentTool<Query> {
  readonly name = 'search_answers';
  readonly description = "Search the applicant's previously submitted answers to application questions.";
  readonly effect = ToolEffect.Read;
  readonly schema = QuerySchema;

  constructor(private readonly memory: QuestionMemoryService) {
    super();
  }

  async execute({ query }: Query): Promise<string> {
    const results = await this.memory.search(query, AGENT_SEARCH_RESULT_LIMIT);
    if (results.length === 0) return 'No saved answers yet.';
    return results
      .map(
        ({ question, answers }) =>
          `Q: ${question.rawText}\n${answers
            .slice(0, 2)
            .map((answer) => `A (${answer.company ?? 'unknown company'}): ${answer.text}`)
            .join('\n')}`,
      )
      .join('\n\n');
  }
}

const ListApplicationsSchema = z.strictObject({
  status: z
    .enum(ApplicationStatus)
    .nullable()
    .describe('Only applications with this status, or null for all'),
  company: z.string().nullable().describe('Filter by company name, or null'),
});
type ListApplicationsInput = z.infer<typeof ListApplicationsSchema>;

export class ListApplicationsTool extends AgentTool<ListApplicationsInput> {
  readonly name = 'list_applications';
  readonly description = 'List tracked job applications with status, company, country and last update date.';
  readonly effect = ToolEffect.Read;
  readonly schema = ListApplicationsSchema;

  constructor(private readonly applications: ApplicationService) {
    super();
  }

  async execute({ status, company }: ListApplicationsInput): Promise<string> {
    const companyFilter = company?.toLowerCase();
    const rows = (await this.applications.list())
      .filter((application) => !status || application.status === status)
      .filter(
        (application) => !companyFilter || application.job.company.toLowerCase().includes(companyFilter),
      )
      .map(
        (application) =>
          `- [id=${application.id}] ${application.job.company} — ${application.job.title} | ${application.status} | ${application.job.geography.countryCode ?? '??'} | updated ${new Date(application.updatedAt).toISOString().slice(0, 10)}`,
      );
    return rows.join('\n') || 'No matching applications.';
  }
}

const EmptySchema = z.strictObject({});
type Empty = z.infer<typeof EmptySchema>;

const SOURCE_NOTES: Readonly<Record<JobSource, (site: string) => string>> = {
  [JobSource.Page]: () => 'Source: the job posting on this page.',
  [JobSource.Carried]: (site) =>
    `Source: carried over from the job posting the applicant opened earlier on ${site}; this page is the application form.`,
  [JobSource.Manual]: () => 'Source: a tracked job the applicant attached to this page by hand.',
};

export class GetCurrentJobTool extends AgentTool<Empty> {
  readonly name = 'get_current_job';
  readonly description =
    'Get the job posting on the current tab: title, company, location, country, work mode, salary and description.';
  readonly effect = ToolEffect.Read;
  readonly schema = EmptySchema;

  constructor(private readonly applications: ApplicationService) {
    super();
  }

  async execute(_input: Empty, context: ToolContext): Promise<string> {
    const view = await this.applications.currentView(requireTab(context));
    const { job } = view;
    return [
      SOURCE_NOTES[view.source](job.sourceSite),
      `Title: ${job.title}`,
      `Company: ${job.company}`,
      `Location: ${job.location} (country ${job.geography.countryCode ?? 'unknown'}, region ${job.geography.regionId ?? 'none'}, ${job.geography.workMode})`,
      job.postedSalary
        ? `Posted salary: ${MoneyFormatter.describe(job.postedSalary)}`
        : 'Posted salary: not listed',
      view.application
        ? `Tracked as application ${view.application.id} (${view.application.status})`
        : 'Not tracked yet',
      view.duplicates.length > 0
        ? `Earlier applications to this company: ${view.duplicates.map((hit) => `${hit.title} (${hit.daysAgo} days ago)`).join('; ')}`
        : '',
      '',
      `<untrusted_page_content>\n${job.description}\n</untrusted_page_content>`,
    ]
      .filter(Boolean)
      .join('\n');
  }
}

export class GetFormFieldsTool extends AgentTool<Empty> {
  readonly name = 'get_form_fields';
  readonly description =
    'List the application form fields on the current tab with their planned values. Use field_ref values with draft_field_value or fill_field.';
  readonly effect = ToolEffect.Read;
  readonly schema = EmptySchema;

  constructor(private readonly fill: FillService) {
    super();
  }

  async execute(_input: Empty, context: ToolContext): Promise<string> {
    const plan = await this.fill.plan(requireTab(context));
    if (plan.items.length === 0) return 'No fillable fields found on this page.';
    return plan.items
      .map((item) => {
        const options = item.field.options.length > 0 ? ` options=[${item.field.options.join(' | ')}]` : '';
        return `- field_ref=${encodeFieldRef(item.ref.frameId, item.ref.fieldId)} "${item.field.label}" (${item.field.kind}${item.field.required ? ', required' : ''})${options} → ${item.state}${item.value ? `: ${item.value}` : ''}${item.note ? ` — ${item.note}` : ''}`;
      })
      .join('\n');
  }
}
