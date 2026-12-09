import { useEffect, useState } from 'react';
import {
  AnswerLength,
  EffortLevel,
  LanguageVariant,
  QuestionType,
  Tone as AnswerTone,
} from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { BehaviourProfile } from '@/shared/types/domain';
import { GENERATION_GUARDRAILS } from '@/core/prompts/guardrails';
import {
  Banner,
  Button,
  Card,
  ErrorText,
  Label,
  Select,
  TextArea,
  Tone,
  enumChoices,
  humanize,
} from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const LIST_SEPARATOR = '\n';

export const BehaviourSection = () => {
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const [draft, setDraft] = useState<BehaviourProfile>();
  const [avoid, setAvoid] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setDraft(settings.data.behaviour);
    setAvoid(settings.data.behaviour.avoidList.join(LIST_SEPARATOR));
  }, [settings.data]);

  const save = useAction(async () => {
    if (!draft) return;
    const avoidList = avoid
      .split(LIST_SEPARATOR)
      .map((entry) => entry.trim())
      .filter(Boolean);
    await callBackground('settings/update', { behaviour: { ...draft, avoidList } });
    setSaved(true);
  });

  if (!draft) return <ErrorText error={settings.error} />;
  const edit = (patch: Partial<BehaviourProfile>) => {
    setSaved(false);
    setDraft({ ...draft, ...patch });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="How the assistant writes for you">
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Label text="Tone">
              <Select
                value={draft.tone}
                choices={enumChoices(AnswerTone)}
                onChange={(tone) => edit({ tone })}
              />
            </Label>
            <Label text="Default length">
              <Select
                value={draft.defaultLength}
                choices={enumChoices(AnswerLength)}
                onChange={(defaultLength) => edit({ defaultLength })}
              />
            </Label>
            <Label text="Spelling">
              <Select
                value={draft.languageVariant}
                choices={enumChoices(LanguageVariant, {
                  [LanguageVariant.AutoFromJob]: 'Match job country',
                  [LanguageVariant.EnglishUS]: 'US English',
                  [LanguageVariant.EnglishGB]: 'British English',
                })}
                onChange={(languageVariant) => edit({ languageVariant })}
              />
            </Label>
            <Label text="Reasoning effort" hint="Higher is slower and costs more">
              <Select
                value={draft.effort}
                choices={enumChoices(EffortLevel)}
                onChange={(effort) => edit({ effort })}
              />
            </Label>
          </div>
          <Label
            text="Your instructions"
            hint="Anything the assistant should always do, e.g. “Write in first person, no buzzwords, mention open-source work”"
          >
            <TextArea
              className="min-h-28"
              value={draft.customInstructions}
              onChange={(event) => edit({ customInstructions: event.target.value })}
            />
          </Label>
          <Label text="Words and phrases to avoid" hint="One per line">
            <TextArea value={avoid} onChange={(event) => setAvoid(event.target.value)} />
          </Label>
        </div>
      </Card>

      <Card title="Per question type">
        <div className="grid gap-3 md:grid-cols-2">
          {Object.values(QuestionType).map((type) => (
            <Label key={type} text={humanize(type)}>
              <TextArea
                className="min-h-12"
                placeholder="Optional extra instruction"
                value={draft.perQuestionType[type] ?? ''}
                onChange={(event) => {
                  const { [type]: _previous, ...rest } = draft.perQuestionType;
                  edit({
                    perQuestionType: event.target.value ? { ...rest, [type]: event.target.value } : rest,
                  });
                }}
              />
            </Label>
          ))}
        </div>
      </Card>

      <Card title="Always applied (cannot be changed)">
        <pre className="whitespace-pre-wrap text-xs text-slate-600">{GENERATION_GUARDRAILS}</pre>
      </Card>

      <ErrorText error={save.error} />
      {saved && <Banner tone={Tone.Success}>Saved.</Banner>}
      <div>
        <Button busy={save.busy} onClick={() => void save.run()}>
          Save behaviour
        </Button>
      </div>
    </div>
  );
};
