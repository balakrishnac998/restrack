import { useState } from 'react';
import { SkillLevel } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import type { Skill } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import { useAction } from '../lib/hooks';
import { Button, ButtonVariant, ErrorText, Label, Select, TextInput, enumChoices } from './primitives';

const NO_LEVEL = { value: '', label: 'Not set' };

export const blankSkill = (name = ''): Skill => ({ id: newId(), name, updatedAt: now() });

export const describeYears = (skill: Skill): string =>
  skill.years === undefined ? '' : `${skill.years} yr${skill.years === 1 ? '' : 's'}`;

export const SkillEditor = ({
  initial,
  onSaved,
  onCancel,
  saveLabel = 'Save skill',
}: {
  initial: Skill;
  onSaved: (skill: Skill) => void;
  onCancel?: () => void;
  saveLabel?: string;
}) => {
  const [draft, setDraft] = useState(initial);
  const [years, setYears] = useState(initial.years === undefined ? '' : String(initial.years));
  const save = useAction(async () => {
    const { years: _years, level, group, ...rest } = draft;
    const parsedYears = years.trim() === '' ? undefined : Number(years);
    const skill: Skill = {
      ...rest,
      ...(parsedYears !== undefined && Number.isFinite(parsedYears) ? { years: parsedYears } : {}),
      ...(level ? { level } : {}),
      ...(group?.trim() ? { group: group.trim() } : {}),
    };
    onSaved(await callBackground('skills/save', skill));
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-4 gap-2">
        <Label text="Skill">
          <TextInput
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Label>
        <Label text="Years">
          <TextInput
            type="number"
            min={0}
            step={0.5}
            value={years}
            onChange={(event) => setYears(event.target.value)}
          />
        </Label>
        <Label text="Level">
          <Select
            value={draft.level ?? ''}
            choices={[NO_LEVEL, ...enumChoices(SkillLevel)]}
            onChange={(level) => {
              const { level: _level, ...rest } = draft;
              setDraft(level ? { ...rest, level: level as SkillLevel } : rest);
            }}
          />
        </Label>
        <Label text="Group">
          <TextInput
            placeholder="e.g. Cloud"
            value={draft.group ?? ''}
            onChange={(event) => setDraft({ ...draft, group: event.target.value })}
          />
        </Label>
      </div>
      <ErrorText error={save.error} />
      <div className="flex gap-2">
        <Button busy={save.busy} disabled={!draft.name.trim()} onClick={() => void save.run()}>
          {saveLabel}
        </Button>
        {onCancel && (
          <Button variant={ButtonVariant.Secondary} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
};
