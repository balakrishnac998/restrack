import { z } from 'zod';
import {
  AnswerSource,
  ApplicationStatus,
  CompBasis,
  CompPeriod,
  FactKey,
  FactScope,
  FieldKind,
  NarrativeType,
  SkillLevel,
  ToolEffect,
} from '@/shared/constants/enums';
import { ADDRESS_FACT_KEYS, factDefinitionFor } from '@/shared/constants/facts';
import { AppError, ErrorCode } from '@/shared/errors';
import type { Address, Fact, FactValue, MoneyValue, Skill } from '@/shared/types/domain';
import { SkillMatcher } from '@/core/skills/SkillMatcher';
import type { FillPlanItem } from '@/shared/types/fill';
import { newId, now } from '@/shared/utils/ids';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import type { AnswerService } from '../../services/AnswerService';
import type { ApplicationService } from '../../services/ApplicationService';
import type { FillService } from '../../services/FillService';
import type { ProfileService } from '../../services/ProfileService';
import type { QuestionMemoryService } from '../../services/QuestionMemoryService';
import { AgentTool, type ToolContext } from '../AgentTool';
import { encodeFieldRef, requireTab } from './readTools';

const findPlanItem = async (fill: FillService, tabId: number, fieldRef: string): Promise<FillPlanItem> => {
  const plan = await fill.plan(tabId);
  const item = plan.items.find(
    (candidate) => encodeFieldRef(candidate.ref.frameId, candidate.ref.fieldId) === fieldRef,
  );
  if (!item)
    throw new AppError(
      ErrorCode.NotFound,
      `No field with field_ref ${fieldRef}. Call get_form_fields again.`,
    );
  return item;
};

const DraftSchema = z.strictObject({
  field_ref: z.string(),
  instruction: z
    .string()
    .nullable()
    .describe('Optional guidance from the applicant for this answer, or null'),
});
type DraftInput = z.infer<typeof DraftSchema>;

export class DraftFieldValueTool extends AgentTool<DraftInput> {
  readonly name = 'draft_field_value';
  readonly description =
    "Draft an answer for one form field using the applicant's profile and past answers. Does not change the page.";
  readonly effect = ToolEffect.Read;
  readonly schema = DraftSchema;

  constructor(
    private readonly fill: FillService,
    private readonly answers: AnswerService,
    private readonly applications: ApplicationService,
  ) {
    super();
  }

  async execute({ field_ref, instruction }: DraftInput, context: ToolContext): Promise<string> {
    const tabId = requireTab(context);
    const item = await findPlanItem(this.fill, tabId, field_ref);
    const { job } = await this.applications.currentView(tabId);
    const { text } = await this.answers.draft({ tabId, item, job, ...(instruction ? { instruction } : {}) });
    return text;
  }
}

const MoneySchema = z.strictObject({
  min: z.number(),
  max: z.number().nullable(),
  currency: z.string().describe('ISO 4217 code'),
  period: z.enum(CompPeriod),
  basis: z.enum(CompBasis),
});

const NON_ADDRESS_FACT_KEYS = Object.values(FactKey).filter((key) => !ADDRESS_FACT_KEYS.has(key));

const SaveFactSchema = z.strictObject({
  key: z.enum(NON_ADDRESS_FACT_KEYS as [FactKey, ...FactKey[]]),
  custom_label: z.string().nullable().describe('Label when key is "custom", otherwise null'),
  text_value: z.string().nullable().describe('Value for text facts, or null for money facts'),
  money_value: MoneySchema.nullable().describe('Value for compensation facts, or null'),
  scope: z.enum(FactScope),
  scope_ref: z
    .string()
    .nullable()
    .describe('Region id for region scope, ISO country code for country scope, null for global'),
});
type SaveFactInput = z.infer<typeof SaveFactSchema>;

const toMoney = ({ max, currency, ...rest }: z.infer<typeof MoneySchema>): MoneyValue => ({
  ...rest,
  currency: currency.toUpperCase(),
  ...(max !== null ? { max } : {}),
});

export class SaveFactTool extends AgentTool<SaveFactInput> {
  readonly name = 'save_fact';
  readonly description =
    'Save or replace one profile fact. Use country or region scope for answers that differ by location (salary, work authorization, notice period, relocation). Addresses and phone numbers use save_address instead.';
  readonly effect = ToolEffect.Write;
  readonly schema = SaveFactSchema;

  constructor(private readonly profile: ProfileService) {
    super();
  }

  async execute(input: SaveFactInput): Promise<string> {
    const value: FactValue | null = input.money_value ? toMoney(input.money_value) : input.text_value;
    if (value === null) throw new AppError(ErrorCode.Validation, 'Provide text_value or money_value');
    const scopeRef = input.scope === FactScope.Global ? undefined : (input.scope_ref ?? undefined);
    const existing = (await this.profile.listFacts()).find(
      (fact) =>
        fact.key === input.key &&
        fact.scope === input.scope &&
        fact.scopeRef === scopeRef &&
        fact.customLabel === (input.custom_label ?? undefined),
    );
    const fact: Fact = {
      id: existing?.id ?? newId(),
      key: input.key,
      value,
      scope: input.scope,
      updatedAt: now(),
      ...(scopeRef
        ? { scopeRef: input.scope === FactScope.Country ? scopeRef.toUpperCase() : scopeRef }
        : {}),
      ...(input.custom_label ? { customLabel: input.custom_label } : {}),
    };
    await this.profile.saveFact(fact);
    return `Saved ${fact.customLabel ?? factDefinitionFor(fact.key).label}.`;
  }

  override summarize(input: SaveFactInput): string {
    const label = input.custom_label ?? factDefinitionFor(input.key).label;
    const value = input.money_value ? MoneyFormatter.describe(toMoney(input.money_value)) : input.text_value;
    const scope = input.scope === FactScope.Global ? 'everywhere' : `${input.scope} ${input.scope_ref ?? ''}`;
    return `Save "${label}" = ${value} (${scope})`;
  }
}

const SaveAddressSchema = z.strictObject({
  country_code: z.string().length(2).describe('ISO 3166-1 alpha-2 country code of the address'),
  label: z.string().describe('Short name such as "Home" or "US address"'),
  line1: z.string(),
  line2: z.string().nullable(),
  city: z.string(),
  state: z.string().nullable(),
  postal_code: z.string().nullable(),
  phone: z.string().nullable().describe('Phone number used with this address, with country code'),
  make_default: z.boolean().describe('True if this is where the applicant currently lives'),
});
type SaveAddressInput = z.infer<typeof SaveAddressSchema>;

const optional = <K extends string>(key: K, value: string | null): Partial<Record<K, string>> =>
  value?.trim() ? ({ [key]: value.trim() } as Record<K, string>) : {};

export class SaveAddressTool extends AgentTool<SaveAddressInput> {
  readonly name = 'save_address';
  readonly description =
    "Save or replace the applicant's address for one country, including the phone number used there. One address per country; the default address is used when a job's country has none.";
  readonly effect = ToolEffect.Write;
  readonly schema = SaveAddressSchema;

  constructor(private readonly profile: ProfileService) {
    super();
  }

  async execute(input: SaveAddressInput): Promise<string> {
    const countryCode = input.country_code.toUpperCase();
    const existing = (await this.profile.listAddresses()).find(
      (address) => address.countryCode === countryCode,
    );
    const address: Address = {
      id: existing?.id ?? newId(),
      label: input.label,
      countryCode,
      line1: input.line1,
      city: input.city,
      isDefault: input.make_default || Boolean(existing?.isDefault),
      updatedAt: now(),
      ...optional('line2', input.line2),
      ...optional('state', input.state),
      ...optional('postalCode', input.postal_code),
      ...optional('phone', input.phone),
      ...(existing?.regionIds ? { regionIds: existing.regionIds } : {}),
    };
    await this.profile.saveAddress(address);
    return `Saved the ${countryCode} address${address.isDefault ? ' as the default' : ''}.`;
  }
}

const SaveSkillSchema = z.strictObject({
  name: z.string().describe('One skill, tool or technology, for example "Kafka"'),
  group: z.string().nullable().describe('Heading such as "Cloud & DevOps"'),
  years: z.number().nonnegative().nullable().describe('Years of experience, only if the applicant stated it'),
  level: z.enum(SkillLevel).nullable(),
});
type SaveSkillInput = z.infer<typeof SaveSkillSchema>;

export class SaveSkillTool extends AgentTool<SaveSkillInput> {
  readonly name = 'save_skill';
  readonly description =
    "Add a skill to the applicant's skill list, or update the years or level of one already there.";
  readonly effect = ToolEffect.Write;
  readonly schema = SaveSkillSchema;

  constructor(private readonly profile: ProfileService) {
    super();
  }

  async execute(input: SaveSkillInput): Promise<string> {
    const existing = new SkillMatcher(await this.profile.listSkills()).byName(input.name);
    const skill: Skill = {
      ...existing,
      id: existing?.id ?? newId(),
      name: existing?.name ?? input.name.trim(),
      updatedAt: now(),
      ...optional('group', input.group),
      ...(input.years !== null ? { years: input.years } : {}),
      ...(input.level ? { level: input.level } : {}),
    };
    await this.profile.saveSkill(skill);
    return `${existing ? 'Updated' : 'Added'} ${skill.name}.`;
  }

  override summarize(input: SaveSkillInput): string {
    return `Save skill "${input.name}"${input.years !== null ? ` (${input.years} years)` : ''}`;
  }
}

const SaveNarrativeSchema = z.strictObject({
  type: z.enum(NarrativeType),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
});
type SaveNarrativeInput = z.infer<typeof SaveNarrativeSchema>;

export class SaveNarrativeTool extends AgentTool<SaveNarrativeInput> {
  readonly name = 'save_narrative';
  readonly description =
    'Add an experience, project, achievement, education or about-me entry to the profile. Use save_skill for skills.';
  readonly effect = ToolEffect.Write;
  readonly schema = SaveNarrativeSchema;

  constructor(private readonly profile: ProfileService) {
    super();
  }

  async execute(input: SaveNarrativeInput): Promise<string> {
    const persona = await this.profile.activePersona();
    await this.profile.saveNarrative({
      id: newId(),
      ...input,
      tags: input.tags.map((tag) => tag.toLowerCase()),
      updatedAt: now(),
      ...(persona && !persona.isDefault ? { personaId: persona.id } : {}),
    });
    return `Saved "${input.title}".`;
  }

  override summarize(input: SaveNarrativeInput): string {
    return `Add ${input.type} "${input.title}"`;
  }
}

const SaveAnswerSchema = z.strictObject({ question: z.string(), answer: z.string() });
type SaveAnswerInput = z.infer<typeof SaveAnswerSchema>;

export class SaveAnswerTool extends AgentTool<SaveAnswerInput> {
  readonly name = 'save_answer';
  readonly description =
    "Remember an answer to an application question for reuse, using the current job's company and location.";
  readonly effect = ToolEffect.Write;
  readonly schema = SaveAnswerSchema;

  constructor(
    private readonly memory: QuestionMemoryService,
    private readonly applications: ApplicationService,
  ) {
    super();
  }

  async execute(input: SaveAnswerInput, context: ToolContext): Promise<string> {
    const job =
      context.tabId !== undefined
        ? (await this.applications.currentView(context.tabId).catch(() => undefined))?.job
        : undefined;
    await this.memory.record({
      label: input.question,
      fieldKind: FieldKind.TextArea,
      options: [],
      text: input.answer,
      source: AnswerSource.AIEdited,
      ...(job ? { company: job.company, geography: job.geography } : {}),
    });
    return 'Answer saved.';
  }

  override summarize(input: SaveAnswerInput): string {
    return `Remember answer for "${input.question}"`;
  }
}

const StatusSchema = z.strictObject({
  application_id: z.string(),
  status: z.enum(ApplicationStatus),
  note: z.string().nullable(),
});
type StatusInput = z.infer<typeof StatusSchema>;

export class UpdateApplicationStatusTool extends AgentTool<StatusInput> {
  readonly name = 'update_application_status';
  readonly description = 'Change the status of a tracked application, with an optional note.';
  readonly effect = ToolEffect.Write;
  readonly schema = StatusSchema;

  constructor(private readonly applications: ApplicationService) {
    super();
  }

  async execute(input: StatusInput): Promise<string> {
    const application = await this.applications.changeStatus(
      input.application_id,
      input.status,
      input.note ?? undefined,
    );
    return `${application.job.company} is now ${application.status}.`;
  }

  override summarize(input: StatusInput): string {
    return `Mark application as ${input.status}${input.note ? ` (${input.note})` : ''}`;
  }
}

const FillFieldSchema = z.strictObject({ field_ref: z.string(), value: z.string() });
type FillFieldInput = z.infer<typeof FillFieldSchema>;

export class FillFieldTool extends AgentTool<FillFieldInput> {
  readonly name = 'fill_field';
  readonly description =
    'Write a value into one form field on the current page. For choice fields use one of the listed options.';
  readonly effect = ToolEffect.Write;
  readonly schema = FillFieldSchema;

  constructor(private readonly fill: FillService) {
    super();
  }

  async execute(input: FillFieldInput, context: ToolContext): Promise<string> {
    const tabId = requireTab(context);
    const item = await findPlanItem(this.fill, tabId, input.field_ref);
    const [outcome] = await this.fill.apply(tabId, [{ ref: item.ref, value: input.value }]);
    if (!outcome?.ok) throw new AppError(ErrorCode.FieldFill, outcome?.reason);
    return `Filled "${item.field.label}".`;
  }

  override summarize(input: FillFieldInput): string {
    return `Fill field with: ${input.value}`;
  }
}
