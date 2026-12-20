import { FactKey, PlanItemKind, PlanItemState } from '@/shared/constants/enums';
import { CHOICE_FIELD_KINDS, PICK_IT_YOURSELF } from '@/shared/constants/fields';
import type { RememberRequest } from '@/shared/messaging/contracts';
import { factDefinitionFor } from '@/shared/constants/facts';
import { REMEMBERED_CHOICES_MAX } from '@/shared/constants/limits';
import { GeographyResolver } from '@/core/geography/GeographyResolver';
import type { Logger } from '@/shared/logging/logger';
import { AppError, ErrorCode } from '@/shared/errors';
import { newId } from '@/shared/utils/ids';
import type { FactValue, JobDetails } from '@/shared/types/domain';
import type {
  FieldDescriptor,
  FillInstruction,
  FillOutcome,
  FillPlan,
  FieldRef,
  FillPlanItem,
  FillScan,
  FilePayload,
  FrameOutcome,
  FrameField,
} from '@/shared/types/fill';
import { FieldClass, FieldClassifier } from '@/core/classification/FieldClassifier';
import { ProfileFieldMatcher } from '@/core/classification/ProfileFieldMatcher';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { OptionMatcher } from '@/core/options/OptionMatcher';
import { resumeFileFor } from '@/core/profile/ResumePicker';
import { ScopedFactResolver } from '@/core/profile/ScopedFactResolver';
import { SkillFieldPlanner } from '@/core/skills/SkillFieldPlanner';
import type { TabGateway } from '../infra/TabGateway';
import type { TabSessionStore } from '../infra/TabSessionStore';
import type { BadgeService } from './BadgeService';
import type { FieldMarkerService } from './FieldMarkerService';
import type { ApplicationService } from './ApplicationService';
import type { JobService } from './JobService';
import type { PageAccessService } from './PageAccessService';
import type { ProfileService, ProfileSnapshot } from './ProfileService';
import type { QuestionMemoryService } from './QuestionMemoryService';

type FillRule = (item: FillPlanItem) => boolean;

const PROFILE_KINDS: ReadonlySet<PlanItemKind> = new Set([PlanItemKind.Fact, PlanItemKind.Skill]);

/**
 * A side-panel scan writes profile values and remembered picks (Yes/No, dropdowns) straight away.
 * Files and remembered free text wait for the user, since they are worth a look before reuse.
 */
const SCAN_FILL: FillRule = (item) =>
  PROFILE_KINDS.has(item.kind) ||
  (item.kind === PlanItemKind.KnownQuestion && CHOICE_FIELD_KINDS.has(item.field.kind));

/** The "Fill known details" shortcut is an explicit request, so it also attaches the resume. */
const QUICK_FILL: FillRule = (item) => SCAN_FILL(item) || item.kind === PlanItemKind.Resume;

/** An apply run the user started fills everything Restrack is sure of, including remembered free text. */
const APPLY_RUN_FILL: FillRule = () => true;

/** A skill-specific answer ("years with Kafka") beats only these generic facts. */
const SKILL_OVERRIDABLE_FACTS: ReadonlySet<FactKey> = new Set([FactKey.TotalExperienceYears]);

interface PlanningContext {
  readonly job: JobDetails;
  readonly resolver: ScopedFactResolver;
  readonly snapshot: ProfileSnapshot;
  readonly profileMatcher: ProfileFieldMatcher;
  readonly resumeFileId: string | undefined;
}

export interface FillBatch {
  readonly batchId: string;
  readonly frameIds: readonly number[];
}

const LEARNED_OPTION_NOTE = 'Using the option you picked last time.';

export class FillService {
  private readonly classifier = new FieldClassifier();
  private readonly optionMatcher = new OptionMatcher();
  private readonly skillPlanner = new SkillFieldPlanner();

  constructor(
    private readonly tabs: TabGateway,
    private readonly jobs: JobService,
    private readonly profile: ProfileService,
    private readonly memory: QuestionMemoryService,
    private readonly applications: ApplicationService,
    private readonly pageAccess: PageAccessService,
    private readonly markers: FieldMarkerService,
    private readonly badge: BadgeService,
    private readonly batches: TabSessionStore<FillBatch>,
    private readonly logger: Logger,
  ) {}

  async plan(tabId: number): Promise<FillPlan> {
    const startedAt = Date.now();
    await this.pageAccess.ensureActive(tabId);
    const [fields, context, snapshot] = await Promise.all([
      this.tabs.scanFields(tabId),
      this.jobs.context(tabId),
      this.profile.snapshot(),
    ]);
    const { job } = context;
    const resolver = new ScopedFactResolver(
      snapshot.facts,
      snapshot.regions,
      job.geography,
      snapshot.addresses,
    );
    const resumeFileId = resumeFileFor(
      snapshot.persona,
      job.geography.countryCode,
      GeographyResolver.regionIdsFor(snapshot.regions, job.geography.countryCode),
    );
    const planning: PlanningContext = {
      job,
      resolver,
      snapshot,
      profileMatcher: ProfileFieldMatcher.forProfile(snapshot.facts, resolver),
      resumeFileId,
    };
    const items: FillPlanItem[] = [];
    for (const field of fields) {
      const item = await this.planField(field, planning);
      if (item) items.push(item);
    }
    const duplicates = await this.applications.duplicatesFor(context);
    await Promise.all([this.markers.refresh(tabId, {}, fields), this.badge.setDuplicates(tabId, duplicates)]);
    this.logger.info('Fill plan built', {
      tabId,
      fields: fields.length,
      items: items.length,
      ready: items.filter((item) => item.state === PlanItemState.Ready).length,
      ms: Date.now() - startedAt,
    });
    return { tabId, job, jobSource: context.source, items, duplicates };
  }

  async scan(tabId: number): Promise<FillScan> {
    const plan = await this.plan(tabId);
    const outcomes = await this.fillReady(tabId, plan, SCAN_FILL);
    this.logger.info('Scan filled known values', {
      tabId,
      filled: outcomes.filter((outcome) => outcome.ok).length,
      failed: outcomes.filter((outcome) => !outcome.ok).length,
    });
    return { plan, outcomes };
  }

  async autoFill(tabId: number): Promise<FillScan> {
    const plan = await this.plan(tabId);
    const outcomes = await this.fillReady(tabId, plan, APPLY_RUN_FILL);
    this.logger.info('Apply run filled known values', {
      tabId,
      filled: outcomes.filter((outcome) => outcome.ok).length,
      failed: outcomes.filter((outcome) => !outcome.ok).length,
    });
    return { plan, outcomes };
  }

  async apply(tabId: number, instructions: readonly FillInstruction[]): Promise<FrameOutcome[]> {
    const byFrame = new Map<number, FillInstruction[]>();
    for (const instruction of instructions) {
      byFrame.set(instruction.ref.frameId, [...(byFrame.get(instruction.ref.frameId) ?? []), instruction]);
    }
    const batchId = newId();
    const outcomes: FrameOutcome[] = [];
    const filled: FieldRef[] = [];
    for (const [frameId, frameInstructions] of byFrame) {
      const withFiles = await Promise.all(
        frameInstructions.map((instruction) => this.attachFile(instruction)),
      );
      const frameOutcomes = await this.tabs.call(tabId, frameId, 'content/fill', {
        batchId,
        instructions: withFiles,
      });
      outcomes.push(...this.inFrame(frameId, frameOutcomes));
      filled.push(...this.succeeded(frameId, frameOutcomes));
    }
    if (byFrame.size > 0) await this.batches.set(tabId, { batchId, frameIds: [...byFrame.keys()] });
    const failed = outcomes.filter((outcome) => !outcome.ok);
    this.logger.info('Fill applied', { tabId, requested: instructions.length, failed: failed.length });
    if (failed.length > 0)
      this.logger.warn('Some fields failed to fill', { reasons: failed.map((outcome) => outcome.reason) });
    await this.markers.refresh(tabId, { filled });
    return outcomes;
  }

  async undo(tabId: number): Promise<FrameOutcome[]> {
    const batch = await this.batches.take(tabId);
    if (!batch) throw new AppError(ErrorCode.NothingToUndo);
    const outcomes: FrameOutcome[] = [];
    const cleared: FieldRef[] = [];
    for (const frameId of batch.frameIds) {
      const frameOutcomes = await this.tabs
        .call(tabId, frameId, 'content/undo', { batchId: batch.batchId })
        .catch((error: unknown) => {
          this.logger.warn('Frame undo failed', { tabId, frameId, error: String(error) });
          return [];
        });
      outcomes.push(...this.inFrame(frameId, frameOutcomes));
      cleared.push(...this.succeeded(frameId, frameOutcomes));
    }
    this.logger.info('Fill undone', {
      tabId,
      restored: cleared.length,
      failed: outcomes.length - cleared.length,
    });
    await this.markers.refresh(tabId, { cleared });
    return outcomes;
  }

  forgetTab(tabId: number): Promise<void> {
    return this.batches.clear(tabId);
  }

  async quickFacts(tabId: number): Promise<{ filled: number; pending: number }> {
    const plan = await this.plan(tabId);
    const outcomes = await this.fillReady(tabId, plan, QUICK_FILL);
    const filled = outcomes.filter((outcome) => outcome.ok).length;
    const pending = plan.items.length - filled;
    await this.tabs.toast(
      tabId,
      `Restrack filled ${filled} field(s). ${pending} need your review in the side panel.`,
    );
    return { filled, pending };
  }

  async remember(input: RememberRequest): Promise<void> {
    await this.memory.record({
      label: input.field.label,
      fieldKind: input.field.kind,
      options: input.field.options,
      text: input.text,
      source: input.source,
      company: input.job.company,
      geography: input.job.geography,
    });
  }

  private async fillReady(tabId: number, plan: FillPlan, shouldFill: FillRule): Promise<FrameOutcome[]> {
    const ready = plan.items.filter(
      (item) => item.state === PlanItemState.Ready && shouldFill(item) && !item.field.currentValue,
    );
    if (ready.length === 0) return [];
    return this.apply(
      tabId,
      ready.map((item) => this.instructionFor(item)),
    );
  }

  instructionFor(item: FillPlanItem): FillInstruction {
    return {
      ref: item.ref,
      value: item.value,
      ...(item.fileId ? { fileId: item.fileId } : {}),
      ...(item.fallbacks ? { fallbacks: item.fallbacks } : {}),
    };
  }

  private async planField(field: FrameField, planning: PlanningContext): Promise<FillPlanItem | undefined> {
    const { job, resolver, snapshot } = planning;
    const ref = { frameId: field.frameId, fieldId: field.fieldId };
    const base = { ref, field };
    const classification = this.classifier.classify(field);
    if (
      classification.kind === FieldClass.Question ||
      (classification.kind === FieldClass.Fact && SKILL_OVERRIDABLE_FACTS.has(classification.key))
    ) {
      const skillPlan = this.skillPlanner.plan(field, snapshot.skills, `${job.title}\n${job.description}`);
      if (skillPlan) return { ...base, kind: PlanItemKind.Skill, ...skillPlan };
    }

    switch (classification.kind) {
      case FieldClass.Skip:
        return undefined;
      case FieldClass.Resume: {
        const fileId = planning.resumeFileId;
        return fileId
          ? {
              ...base,
              kind: PlanItemKind.Resume,
              state: PlanItemState.Ready,
              value: snapshot.persona?.name ?? '',
              fileId,
            }
          : {
              ...base,
              kind: PlanItemKind.Resume,
              state: PlanItemState.NeedsInput,
              value: '',
              note: 'Add a resume to your persona in Profile.',
            };
      }
      case FieldClass.Fact:
        return this.planFact(base, classification.key, field, job, resolver);
      case FieldClass.Question: {
        const saved = planning.profileMatcher.match(field);
        const fromProfile =
          saved && (await this.planFact(base, saved.key, field, job, resolver, saved.customLabel));
        if (fromProfile?.state === PlanItemState.Ready) {
          this.logger.debug('Matched a field to a saved detail by its wording', { key: saved?.key });
          return fromProfile;
        }
        return this.planQuestion(base, field, job);
      }
    }
  }

  private async planFact(
    base: Pick<FillPlanItem, 'ref' | 'field'>,
    key: FactKey,
    field: FieldDescriptor,
    job: JobDetails,
    resolver: ScopedFactResolver,
    customLabel?: string,
  ): Promise<FillPlanItem | undefined> {
    const definition = factDefinitionFor(key);
    const label = customLabel ?? definition.label;
    const resolution = resolver.resolve(key, customLabel);
    if (resolution.blankInAddress) return undefined;
    const common = { ...base, kind: PlanItemKind.Fact, factKey: key };
    if (resolution.missingForGeography) {
      const country = GeographyResolver.country(job.geography.countryCode)?.name ?? job.geography.countryCode;
      return {
        ...common,
        state: PlanItemState.NeedsInput,
        value: '',
        note: `No ${label.toLowerCase()} saved for ${country} yet.`,
      };
    }
    if (resolution.value === undefined) {
      return {
        ...common,
        state: PlanItemState.NeedsInput,
        value: '',
        note: `${label} is not in your profile yet.`,
      };
    }
    const value = this.valueForField(resolution.value, field);
    const remembered = await this.rememberedChoices(field, job, definition.geographySensitive);
    if (value === undefined) {
      const learned = this.firstOption(remembered, field);
      if (learned) {
        this.logger.debug('Using a remembered option for a fact field', { key });
        return { ...common, state: PlanItemState.Ready, value: learned, note: LEARNED_OPTION_NOTE };
      }
      return {
        ...common,
        state: PlanItemState.NeedsInput,
        value: '',
        note: `None of the options match your ${label.toLowerCase()}. ${PICK_IT_YOURSELF}`,
      };
    }
    return {
      ...common,
      state: PlanItemState.Ready,
      value,
      ...(remembered.length > 0 ? { fallbacks: remembered } : {}),
    };
  }

  private async rememberedChoices(
    field: FieldDescriptor,
    job: JobDetails,
    sameCountryOnly: boolean,
  ): Promise<string[]> {
    if (!CHOICE_FIELD_KINDS.has(field.kind)) return [];
    const recalled = await this.memory.recall(field.label || field.name, job.company, job.geography);
    const texts = (recalled?.answers ?? [])
      .filter((answer) => !sameCountryOnly || answer.countryCode === job.geography.countryCode)
      .map((answer) => answer.text);
    return [...new Set(texts)].slice(0, REMEMBERED_CHOICES_MAX);
  }

  private firstOption(candidates: readonly string[], field: FieldDescriptor): string | undefined {
    if (OptionMatcher.selectable(field.options).length === 0) return undefined;
    for (const candidate of candidates) {
      const option = this.optionMatcher.match(candidate, field.options);
      if (option) return option;
    }
    return undefined;
  }

  private async planQuestion(
    base: Pick<FillPlanItem, 'ref' | 'field'>,
    field: FieldDescriptor,
    job: JobDetails,
  ): Promise<FillPlanItem> {
    const label = field.label || field.placeholder || field.name;
    const recalled = await this.memory.recall(label, job.company, job.geography);
    const answers = recalled?.answers ?? [];
    const best = answers.find((answer) => this.valueForField(answer.text, field) !== undefined);
    const value = best ? this.valueForField(best.text, field) : undefined;
    const fallbacks = CHOICE_FIELD_KINDS.has(field.kind)
      ? [...new Set(answers.map((answer) => answer.text))]
          .filter((text) => text !== best?.text)
          .slice(0, REMEMBERED_CHOICES_MAX)
      : [];
    if (recalled && value !== undefined) {
      return {
        ...base,
        kind: PlanItemKind.KnownQuestion,
        state: PlanItemState.Ready,
        value,
        ...(fallbacks.length > 0 ? { fallbacks } : {}),
        questionId: recalled.question.id,
        questionType: recalled.question.type,
        note:
          best?.company && best.company !== job.company ? `Previously used for ${best.company}.` : undefined,
      };
    }
    const remembered = recalled
      ? { questionId: recalled.question.id, questionType: recalled.question.type }
      : {};
    if (OptionMatcher.selectable(field.options).length > 0 && CHOICE_FIELD_KINDS.has(field.kind)) {
      return {
        ...base,
        kind: PlanItemKind.ChoiceQuestion,
        state: PlanItemState.NeedsInput,
        value: '',
        ...remembered,
      };
    }
    return {
      ...base,
      kind: PlanItemKind.OpenQuestion,
      state: PlanItemState.NeedsDraft,
      value: '',
      ...remembered,
    };
  }

  private valueForField(value: FactValue, field: FieldDescriptor): string | undefined {
    if (typeof value !== 'string') return MoneyFormatter.forField(value, field) || undefined;
    if (CHOICE_FIELD_KINDS.has(field.kind) && field.options.length > 0)
      return this.optionMatcher.match(value, field.options);
    return field.maxLength ? value.slice(0, field.maxLength) : value;
  }

  private inFrame(frameId: number, outcomes: readonly FillOutcome[]): FrameOutcome[] {
    return outcomes.map((outcome) => ({ ...outcome, frameId }));
  }

  private succeeded(frameId: number, outcomes: readonly FillOutcome[]): FieldRef[] {
    return outcomes.filter((outcome) => outcome.ok).map((outcome) => ({ frameId, fieldId: outcome.fieldId }));
  }

  private async attachFile(instruction: FillInstruction): Promise<FillInstruction & { file?: FilePayload }> {
    if (!instruction.fileId) return instruction;
    const file = await this.profile.getFile(instruction.fileId);
    return file ? { ...instruction, file } : instruction;
  }
}
