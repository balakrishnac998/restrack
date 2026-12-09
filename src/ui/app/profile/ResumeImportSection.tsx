import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic, type ResumeProposal } from '@/shared/messaging/contracts';
import { fileToBase64 } from '@/shared/utils/encoding';
import { Banner, Card, ErrorText, Label, Select, TextArea, Tone } from '../../components/primitives';
import { AiButton, AiOffNote } from '../../components/ai';
import { useAction, useBackground } from '../../lib/hooks';
import { RESUME_ACCEPT } from '../../lib/resumeFormats';
import { ResumeReview } from './ResumeReview';

export const ResumeImportSection = () => {
  const personas = useBackground('personas/list', [DataTopic.Profile]);
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const [personaId, setPersonaId] = useState<string>();
  const [text, setText] = useState('');
  const [file, setFile] = useState<File>();
  const [proposal, setProposal] = useState<ResumeProposal>();
  const [saved, setSaved] = useState(false);
  const [proposalKey, setProposalKey] = useState(0);
  const targetPersona = personaId ?? settings.data?.activePersonaId ?? personas.data?.[0]?.id;

  const read = useAction(async (chosen: File) => {
    setFile(chosen);
    const { extractResumeText } = await import('../../lib/resumeText');
    setText(await extractResumeText(chosen));
    setProposal(undefined);
    setSaved(false);
  });

  const extract = useAction(async () => {
    const result = await callBackground('resume/extract', {
      text,
      ...(targetPersona ? { personaId: targetPersona } : {}),
    });
    setProposal(result);
    setProposalKey((current) => current + 1);
    setSaved(false);
  });

  const attachAndFinish = async () => {
    const persona = personas.data?.find((candidate) => candidate.id === targetPersona);
    if (file && persona) {
      const { id } = await callBackground('files/save', {
        name: file.name,
        mime: file.type,
        dataBase64: await fileToBase64(file),
      });
      await callBackground('personas/save', { ...persona, resumeFileId: id });
    }
    setProposal(undefined);
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="1. Choose your resume">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">
            The text is read locally, then sent once to your AI provider to pull out your summary, experience,
            projects, skills, education, certifications and contact details. You review everything before it
            is saved.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Label text="File (PDF, DOCX or TXT)">
              <input
                type="file"
                accept={RESUME_ACCEPT}
                onChange={(event) => event.target.files?.[0] && void read.run(event.target.files[0])}
              />
            </Label>
            <Label text="Persona" hint="The file is also attached to this persona for upload fields">
              <Select
                value={targetPersona ?? ''}
                choices={(personas.data ?? []).map((persona) => ({ value: persona.id, label: persona.name }))}
                onChange={setPersonaId}
              />
            </Label>
          </div>
          {text && (
            <TextArea
              className="min-h-48 font-mono text-xs"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
          <div>
            <AiButton busy={extract.busy} disabled={!text.trim()} onClick={() => void extract.run()}>
              Import summary, experience, skills and more
            </AiButton>
          </div>
          <AiOffNote>
            Reading your resume into the profile uses AI. You can still attach the file for upload fields
            under Personas and add your details by hand.
          </AiOffNote>
          <ErrorText error={read.error ?? extract.error} />
        </div>
      </Card>

      {saved && <Banner tone={Tone.Success}>Saved to your profile.</Banner>}

      {proposal && (
        <ResumeReview
          key={proposalKey}
          proposal={proposal}
          personaId={targetPersona}
          onSaved={attachAndFinish}
        />
      )}
    </div>
  );
};
