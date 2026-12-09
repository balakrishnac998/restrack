import { useState } from 'react';
import { NarrativeType } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Narrative } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  Label,
  Select,
  TextArea,
  TextInput,
  enumChoices,
} from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const NO_PERSONA = '';
const TAG_SEPARATOR = ',';

const blankNarrative = (): Narrative => ({
  id: newId(),
  type: NarrativeType.Project,
  title: '',
  body: '',
  tags: [],
  updatedAt: now(),
});

export const NarrativesSection = () => {
  const narratives = useBackground('narratives/list', [DataTopic.Profile]);
  const personas = useBackground('personas/list', [DataTopic.Profile]);
  const [editing, setEditing] = useState<Narrative>();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Stories are your experience, projects and achievements in your own words. The assistant picks the
          most relevant ones when drafting answers.
        </p>
        <Button onClick={() => setEditing(blankNarrative())}>Add story</Button>
      </div>
      <ErrorText error={narratives.error} />
      {editing && (
        <NarrativeEditor
          narrative={editing}
          personas={personas.data ?? []}
          onDone={() => {
            setEditing(undefined);
            narratives.reload();
          }}
        />
      )}
      {narratives.data?.length === 0 && !editing && (
        <Empty>No stories yet. Import a resume or add one.</Empty>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {narratives.data?.map((narrative) => (
          <Card
            key={narrative.id}
            title={narrative.title || 'Untitled'}
            actions={
              <Button variant={ButtonVariant.Ghost} onClick={() => setEditing(narrative)}>
                Edit
              </Button>
            }
          >
            <div className="mb-2 flex flex-wrap gap-1">
              <Badge>{narrative.type}</Badge>
              {narrative.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
            <p className="line-clamp-4 whitespace-pre-wrap text-sm text-slate-700">{narrative.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
};

const NarrativeEditor = ({
  narrative,
  personas,
  onDone,
}: {
  narrative: Narrative;
  personas: readonly { id: string; name: string }[];
  onDone: () => void;
}) => {
  const [draft, setDraft] = useState(narrative);
  const [tags, setTags] = useState(narrative.tags.join(`${TAG_SEPARATOR} `));
  const save = useAction(async () => {
    const parsedTags = tags
      .split(TAG_SEPARATOR)
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean);
    await callBackground('narratives/save', { ...draft, tags: parsedTags, updatedAt: now() });
    onDone();
  });
  const remove = useAction(async () => {
    await callBackground('narratives/delete', { id: draft.id });
    onDone();
  });
  return (
    <Card title="Story">
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-3 gap-2">
          <Label text="Title">
            <TextInput
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </Label>
          <Label text="Type">
            <Select
              value={draft.type}
              choices={enumChoices(NarrativeType)}
              onChange={(type) => setDraft({ ...draft, type })}
            />
          </Label>
          <Label text="Persona">
            <Select
              value={draft.personaId ?? NO_PERSONA}
              choices={[
                { value: NO_PERSONA, label: 'All personas' },
                ...personas.map((persona) => ({ value: persona.id, label: persona.name })),
              ]}
              onChange={(personaId) => {
                const { personaId: _previous, ...rest } = draft;
                setDraft(personaId ? { ...rest, personaId } : rest);
              }}
            />
          </Label>
        </div>
        <Label text="Story" hint="Situation, what you did, and the measurable result work best.">
          <TextArea
            className="min-h-40"
            value={draft.body}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
          />
        </Label>
        <Label text="Tags" hint="Comma separated, e.g. leadership, python, migration">
          <TextInput value={tags} onChange={(event) => setTags(event.target.value)} />
        </Label>
        <ErrorText error={save.error ?? remove.error} />
        <div className="flex gap-2">
          <Button
            busy={save.busy}
            disabled={!draft.title.trim() || !draft.body.trim()}
            onClick={() => void save.run()}
          >
            Save
          </Button>
          <Button variant={ButtonVariant.Secondary} onClick={onDone}>
            Cancel
          </Button>
          <Button variant={ButtonVariant.Danger} busy={remove.busy} onClick={() => void remove.run()}>
            Delete
          </Button>
        </div>
      </div>
    </Card>
  );
};
