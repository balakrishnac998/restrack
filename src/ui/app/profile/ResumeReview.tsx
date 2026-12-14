import { type ReactNode, useState } from 'react';
import { NarrativeType, SectionImportChoice, ValueImportChoice } from '@/shared/constants/enums';
import { factDefinitionFor } from '@/shared/constants/facts';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic, type ResumeProposal } from '@/shared/messaging/contracts';
import type { Address, Fact, Narrative, Skill } from '@/shared/types/domain';
import {
  type SectionChoices,
  isAlreadySaved,
  planFactImport,
  planNarrativeImport,
  planSkillImport,
  resolveChoice,
  savedFactFor,
  savedInSection,
  sectionChoice,
} from '@/core/profile/resumeMerge';
import { AddressEditor, AddressSummary } from '../../components/address';
import { Badge, Banner, Button, Card, ErrorText, Select, Tone } from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const NARRATIVE_GROUPS: readonly { type: NarrativeType; label: string }[] = [
  { type: NarrativeType.About, label: 'Summary' },
  { type: NarrativeType.Experience, label: 'Experience' },
  { type: NarrativeType.Project, label: 'Projects' },
  { type: NarrativeType.Education, label: 'Education' },
  { type: NarrativeType.Achievement, label: 'Certifications and awards' },
];

const sectionChoices = (savedCount: number) => [
  { value: SectionImportChoice.KeepMine, label: `Keep my ${savedCount} saved, skip imported` },
  { value: SectionImportChoice.Replace, label: `Replace my ${savedCount} saved with imported` },
  { value: SectionImportChoice.Add, label: 'Add imported to my saved ones' },
];

const valueText = (fact: Fact): string => (typeof fact.value === 'string' ? fact.value : '');

const ValueChoice = ({
  name,
  choice,
  saved,
  imported,
  onChange,
}: {
  name: string;
  choice: ValueImportChoice;
  saved: ReactNode;
  imported: ReactNode;
  onChange: (choice: ValueImportChoice) => void;
}) => (
  <div className="grid grid-cols-2 gap-2 text-sm">
    {[
      { value: ValueImportChoice.Saved, title: 'Keep saved', body: saved },
      { value: ValueImportChoice.Imported, title: 'Use imported', body: imported },
    ].map((option) => (
      <label
        key={option.value}
        className={`flex items-start gap-2 rounded-md border p-2 ${choice === option.value ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200'}`}
      >
        <input
          type="radio"
          name={name}
          checked={choice === option.value}
          onChange={() => onChange(option.value)}
        />
        <span>
          <span className="block text-xs text-slate-500">{option.title}</span>
          {option.body}
        </span>
      </label>
    ))}
  </div>
);

const NarrativeItem = ({ narrative }: { narrative: Narrative }) => (
  <span>
    <span className="font-medium">{narrative.title}</span>
    <span className="block whitespace-pre-wrap text-slate-600">{narrative.body}</span>
    {narrative.tags.length > 0 && (
      <span className="mt-1 flex flex-wrap gap-1">
        {narrative.tags.map((tag) => (
          <Badge key={tag}>{tag}</Badge>
        ))}
      </span>
    )}
  </span>
);

const AddressReview = ({ proposed, saved }: { proposed: Address; saved: readonly Address[] }) => {
  const existing = saved.find((address) => address.countryCode === proposed.countryCode);
  const [choice, setChoice] = useState(ValueImportChoice.Saved);
  const [done, setDone] = useState(false);
  if (done) return <Banner tone={Tone.Success}>Address saved. Manage it under Addresses.</Banner>;
  if (!existing) return <AddressEditor initial={proposed} onSaved={() => setDone(true)} />;
  return (
    <div className="flex flex-col gap-2">
      <ValueChoice
        name="address"
        choice={choice}
        saved={<AddressSummary address={existing} />}
        imported={
          <AddressSummary address={{ ...proposed, label: existing.label, isDefault: existing.isDefault }} />
        }
        onChange={setChoice}
      />
      {choice === ValueImportChoice.Imported && (
        <AddressEditor
          initial={{
            ...proposed,
            id: existing.id,
            label: existing.label,
            isDefault: existing.isDefault,
            ...(existing.regionIds ? { regionIds: existing.regionIds } : {}),
          }}
          saveLabel="Update saved address"
          onSaved={() => setDone(true)}
        />
      )}
    </div>
  );
};

const UNGROUPED = 'Other';

const SkillsReview = ({
  imported,
  saved,
  choice,
  excluded,
  onChoice,
  onToggle,
}: {
  imported: readonly Skill[];
  saved: readonly Skill[];
  choice: SectionImportChoice;
  excluded: ReadonlySet<string>;
  onChoice: (choice: SectionImportChoice) => void;
  onToggle: (id: string) => void;
}) => {
  const importing = choice !== SectionImportChoice.KeepMine;
  const groups = [...new Set(imported.map((skill) => skill.group ?? UNGROUPED))];
  const savedNames = new Set(saved.map((skill) => skill.name.toLowerCase()));
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Skills ({imported.length} imported)</h3>
      {saved.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md bg-slate-50 p-2">
          <Select value={choice} choices={sectionChoices(saved.length)} onChange={onChoice} />
          {choice === SectionImportChoice.Replace && (
            <span className="text-xs text-amber-700">
              Saved skills that are not in this resume will be deleted. Years you saved are kept.
            </span>
          )}
        </div>
      )}
      {groups.map((group) => (
        <div key={group} className={`flex flex-col gap-1 ${importing ? '' : 'opacity-50'}`}>
          <span className="text-xs font-medium text-slate-500">{group}</span>
          <div className="flex flex-wrap gap-2">
            {imported
              .filter((skill) => (skill.group ?? UNGROUPED) === group)
              .map((skill) => (
                <label
                  key={skill.id}
                  className="flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-sm"
                >
                  <input
                    type="checkbox"
                    disabled={!importing}
                    checked={importing && !excluded.has(skill.id)}
                    onChange={() => onToggle(skill.id)}
                  />
                  {skill.name}
                  {savedNames.has(skill.name.toLowerCase()) && <Badge>saved</Badge>}
                </label>
              ))}
          </div>
        </div>
      ))}
    </section>
  );
};

export const ResumeReview = ({
  proposal,
  personaId,
  onSaved,
}: {
  proposal: ResumeProposal;
  personaId: string | undefined;
  onSaved: () => Promise<void>;
}) => {
  const facts = useBackground('facts/list', [DataTopic.Profile]);
  const narratives = useBackground('narratives/list', [DataTopic.Profile]);
  const addresses = useBackground('addresses/list', [DataTopic.Profile]);
  const skills = useBackground('skills/list', [DataTopic.Profile]);
  const [skillChoice, setSkillChoice] = useState<SectionImportChoice>();
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [sections, setSections] = useState<SectionChoices>({});
  const [factChoices, setFactChoices] = useState<Record<string, ValueImportChoice>>({});
  const savedFacts = facts.data ?? [];
  const savedNarratives = narratives.data ?? [];
  const savedSkills = skills.data ?? [];
  const loaded = Boolean(facts.data && narratives.data && addresses.data && skills.data);

  const included = <T extends { id: string }>(items: readonly T[]) =>
    items.filter((item) => !excluded.has(item.id));
  const factPlan = planFactImport(included(proposal.facts), savedFacts, factChoices);
  const narrativePlan = planNarrativeImport(
    included(proposal.narratives),
    savedNarratives,
    sections,
    personaId,
  );
  const skillPlan = planSkillImport(included(proposal.skills), savedSkills, skillChoice);
  const changeCount =
    factPlan.length +
    narrativePlan.save.length +
    narrativePlan.remove.length +
    skillPlan.save.length +
    skillPlan.remove.length;

  const toggle = (id: string) =>
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = useAction(async () => {
    await Promise.all([
      ...narrativePlan.remove.map((id) => callBackground('narratives/delete', { id })),
      ...skillPlan.remove.map((id) => callBackground('skills/delete', { id })),
    ]);
    await Promise.all([
      ...skillPlan.save.map((skill) => callBackground('skills/save', skill)),
      ...factPlan.map((fact) => callBackground('facts/save', fact)),
      ...narrativePlan.save.map((narrative) => callBackground('narratives/save', narrative)),
    ]);
    await onSaved();
  });

  return (
    <Card title="2. Review what to keep">
      <div className="flex flex-col gap-4">
        <ErrorText error={facts.error ?? narratives.error ?? addresses.error ?? skills.error} />
        {proposal.facts.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Facts</h3>
            {proposal.facts.map((fact) => {
              const label = factDefinitionFor(fact.key).label;
              const existing = savedFactFor(fact, savedFacts);
              if (isAlreadySaved(fact, savedFacts)) {
                return (
                  <div key={fact.id} className="text-sm text-slate-500">
                    <span className="font-medium">{label}:</span> {valueText(fact)}{' '}
                    <Badge>already saved</Badge>
                  </div>
                );
              }
              if (existing) {
                return (
                  <div key={fact.id} className="flex flex-col gap-1">
                    <span className="text-sm font-medium">{label}</span>
                    <ValueChoice
                      name={fact.id}
                      choice={factChoices[fact.id] ?? ValueImportChoice.Saved}
                      saved={valueText(existing)}
                      imported={valueText(fact)}
                      onChange={(choice) => setFactChoices((current) => ({ ...current, [fact.id]: choice }))}
                    />
                  </div>
                );
              }
              return (
                <label key={fact.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={!excluded.has(fact.id)} onChange={() => toggle(fact.id)} />
                  <span>
                    <span className="font-medium">{label}: </span>
                    {valueText(fact)}
                  </span>
                </label>
              );
            })}
          </section>
        )}

        {proposal.address && loaded && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Address</h3>
            <AddressReview proposed={proposal.address} saved={addresses.data ?? []} />
          </section>
        )}

        {NARRATIVE_GROUPS.map(({ type, label }) => {
          const group = proposal.narratives.filter((narrative) => narrative.type === type);
          if (group.length === 0) return null;
          const existing = savedInSection(savedNarratives, type, personaId);
          const choice = sectionChoice(sections, type, existing.length);
          const importing = choice !== SectionImportChoice.KeepMine;
          return (
            <section key={type} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">
                {label} ({group.length} imported)
              </h3>
              {existing.length > 0 && (
                <div className="flex flex-col gap-1 rounded-md bg-slate-50 p-2">
                  <Select
                    value={choice}
                    choices={sectionChoices(existing.length)}
                    onChange={(next) => setSections((current) => ({ ...current, [type]: next }))}
                  />
                  <span className="text-xs text-slate-500">
                    Saved: {existing.map((narrative) => narrative.title).join('; ')}
                  </span>
                  {choice === SectionImportChoice.Replace && (
                    <span className="text-xs text-amber-700">
                      Your {existing.length} saved {label.toLowerCase()} entries will be deleted when you
                      save.
                    </span>
                  )}
                </div>
              )}
              {group.map((narrative) => (
                <label
                  key={narrative.id}
                  className={`flex items-start gap-2 text-sm ${importing ? '' : 'opacity-50'}`}
                >
                  <input
                    type="checkbox"
                    disabled={!importing}
                    checked={importing && !excluded.has(narrative.id)}
                    onChange={() => toggle(narrative.id)}
                  />
                  <NarrativeItem narrative={narrative} />
                </label>
              ))}
            </section>
          );
        })}

        {proposal.skills.length > 0 && (
          <SkillsReview
            imported={proposal.skills}
            saved={savedSkills}
            choice={resolveChoice(skillChoice, savedSkills.length)}
            excluded={excluded}
            onChoice={setSkillChoice}
            onToggle={toggle}
          />
        )}

        <ErrorText error={save.error} />
        <div>
          <Button busy={save.busy} disabled={!loaded} onClick={() => void save.run()}>
            {changeCount > 0 ? `Save ${changeCount} changes` : 'Finish'}
          </Button>
        </div>
      </div>
    </Card>
  );
};
