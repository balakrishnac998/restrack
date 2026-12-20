import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Persona } from '@/shared/types/domain';
import { fileToBase64 } from '@/shared/utils/encoding';
import { newId } from '@/shared/utils/ids';
import { Badge, Button, ButtonVariant, Card, ErrorText, Label, TextInput } from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';
import { RESUME_ACCEPT } from '../../lib/resumeFormats';
import { CountryResumes } from './CountryResumes';

export const PersonasSection = () => {
  const personas = useBackground('personas/list', [DataTopic.Profile]);
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const add = useAction(() =>
    callBackground('personas/save', { id: newId(), name: 'New persona', headline: '', isDefault: false }),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Personas let you apply as, for example, a “Backend engineer” and a “Data engineer” with different
          resumes and stories. The active persona is used for filling and drafting.
        </p>
        <Button busy={add.busy} onClick={() => void add.run()}>
          Add persona
        </Button>
      </div>
      <ErrorText error={personas.error ?? add.error} />
      <div className="grid gap-3 md:grid-cols-2">
        {personas.data?.map((persona) => (
          <PersonaCard
            key={persona.id}
            persona={persona}
            active={settings.data?.activePersonaId === persona.id}
          />
        ))}
      </div>
    </div>
  );
};

const PersonaCard = ({ persona, active }: { persona: Persona; active: boolean }) => {
  const [draft, setDraft] = useState(persona);
  const save = useAction((next: Persona) => callBackground('personas/save', next));
  const activate = useAction(() => callBackground('settings/update', { activePersonaId: persona.id }));
  const remove = useAction(() => callBackground('personas/delete', { id: persona.id }));
  const upload = useAction(async (file: File) => {
    const { id } = await callBackground('files/save', {
      name: file.name,
      mime: file.type,
      dataBase64: await fileToBase64(file),
    });
    await save.run({ ...persona, name: draft.name, headline: draft.headline, resumeFileId: id });
  });
  const changed = draft.name !== persona.name || draft.headline !== persona.headline;

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {persona.name} {active && <Badge>active</Badge>}
        </span>
      }
      actions={
        !active && (
          <Button variant={ButtonVariant.Ghost} busy={activate.busy} onClick={() => void activate.run()}>
            Make active
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-2">
        <Label text="Name">
          <TextInput
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Label>
        <Label
          text="Headline"
          hint="One line the assistant uses to frame answers, e.g. “Backend engineer, 6 years, payments”"
        >
          <TextInput
            value={draft.headline}
            onChange={(event) => setDraft({ ...draft, headline: event.target.value })}
          />
        </Label>
        <Label text={persona.resumeFileId ? 'Resume attached — replace' : 'Resume for upload fields'}>
          <input
            type="file"
            accept={RESUME_ACCEPT}
            onChange={(event) => event.target.files?.[0] && void upload.run(event.target.files[0])}
          />
        </Label>
        <CountryResumes persona={persona} />
        <ErrorText error={save.error ?? activate.error ?? remove.error ?? upload.error} />
        <div className="flex gap-2">
          <Button
            disabled={!changed}
            busy={save.busy}
            onClick={() => void save.run({ ...persona, name: draft.name, headline: draft.headline })}
          >
            Save
          </Button>
          {!persona.isDefault && !active && (
            <Button variant={ButtonVariant.Danger} busy={remove.busy} onClick={() => void remove.run()}>
              Delete
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};
