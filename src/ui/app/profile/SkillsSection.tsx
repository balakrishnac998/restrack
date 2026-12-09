import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Skill } from '@/shared/types/domain';
import { now } from '@/shared/utils/ids';
import { mergeSkills, skillsFromText } from '@/core/skills/skillsFromText';
import { SkillEditor, blankSkill, describeYears } from '../../components/skills';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  TextArea,
  humanize,
} from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const UNGROUPED = 'Other';
const NEW_SKILL = 'new';
const PASTE_PLACEHOLDER = 'Cloud: AWS, Azure, Docker\nLanguages: Java, Python, TypeScript';

const groupOf = (skill: Skill): string => skill.group || UNGROUPED;

export const SkillsSection = () => {
  const skills = useBackground('skills/list', [DataTopic.Profile]);
  const [editing, setEditing] = useState<string>();
  const [pasted, setPasted] = useState('');
  const all = skills.data ?? [];
  const groups = [...new Set(all.map(groupOf))].sort();
  const close = () => setEditing(undefined);

  const addPasted = useAction(async () => {
    const added = mergeSkills(all, skillsFromText(pasted, undefined, now()));
    for (const skill of added) await callBackground('skills/save', skill);
    setPasted('');
  });
  const remove = useAction(async (skill: Skill) => {
    await callBackground('skills/delete', { id: skill.id });
  });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        One entry per skill. Skills fields on forms are filled from this list, with the ones the job asks for
        first. Years answer questions like “How many years of experience with Kafka?”; if a skill has no
        years, you are asked instead of a guess. Drafts only mention skills that match the job.
      </p>
      <ErrorText error={skills.error ?? remove.error} />

      <Card title="Add skills">
        <div className="flex flex-col gap-3">
          {editing === NEW_SKILL ? (
            <SkillEditor initial={blankSkill()} onSaved={close} onCancel={close} />
          ) : (
            <div>
              <Button onClick={() => setEditing(NEW_SKILL)}>Add one skill</Button>
            </div>
          )}
          <TextArea
            className="min-h-20 text-sm"
            placeholder={PASTE_PLACEHOLDER}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
          />
          <ErrorText error={addPasted.error} />
          <div>
            <Button
              variant={ButtonVariant.Secondary}
              busy={addPasted.busy}
              disabled={!pasted.trim()}
              onClick={() => void addPasted.run()}
            >
              Add pasted skills
            </Button>
          </div>
        </div>
      </Card>

      {all.length === 0 && <Empty>No skills yet. Import your resume or add them above.</Empty>}
      {groups.map((group) => (
        <Card key={group} title={`${group} (${all.filter((skill) => groupOf(skill) === group).length})`}>
          <div className="flex flex-col divide-y divide-slate-100">
            {all
              .filter((skill) => groupOf(skill) === group)
              .sort((left, right) => left.name.localeCompare(right.name))
              .map((skill) =>
                editing === skill.id ? (
                  <div key={skill.id} className="py-2">
                    <SkillEditor initial={skill} onSaved={close} onCancel={close} />
                  </div>
                ) : (
                  <div key={skill.id} className="flex items-center gap-2 py-1.5 text-sm">
                    <span className="flex-1 font-medium">{skill.name}</span>
                    {skill.years === undefined ? (
                      <span className="text-xs text-slate-400">no years</span>
                    ) : (
                      <Badge>{describeYears(skill)}</Badge>
                    )}
                    {skill.level && <Badge>{humanize(skill.level)}</Badge>}
                    <Button variant={ButtonVariant.Ghost} onClick={() => setEditing(skill.id)}>
                      Edit
                    </Button>
                    <Button variant={ButtonVariant.Ghost} onClick={() => void remove.run(skill)}>
                      Delete
                    </Button>
                  </div>
                ),
              )}
          </div>
        </Card>
      ))}
    </div>
  );
};
