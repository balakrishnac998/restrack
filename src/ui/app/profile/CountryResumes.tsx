import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Persona, PersonaResume } from '@/shared/types/domain';
import { fileToBase64 } from '@/shared/utils/encoding';
import { COUNTRY_CHOICES, countryName } from '../../components/domain';
import {
  Button,
  ButtonVariant,
  ErrorText,
  Label,
  MultiChoiceButtons,
  Select,
} from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';
import { RESUME_ACCEPT } from '../../lib/resumeFormats';

const CHOOSE_COUNTRY = { value: '', label: 'Choose a country' };

/** Extra resumes for jobs in particular countries or regions, such as a version with a local address. */
export const CountryResumes = ({ persona }: { persona: Persona }) => {
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const [countryCode, setCountryCode] = useState('');
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const resumes = persona.countryResumes ?? [];
  const regionName = (id: string) => regions.data?.find((region) => region.id === id)?.name ?? id;

  const save = useAction((countryResumes: PersonaResume[]) =>
    callBackground('personas/save', { ...persona, countryResumes }),
  );
  const upload = useAction(async (file: File) => {
    const { id } = await callBackground('files/save', {
      name: file.name,
      mime: file.type,
      dataBase64: await fileToBase64(file),
    });
    const added: PersonaResume = { fileId: id, countryCode, ...(regionIds.length > 0 ? { regionIds } : {}) };
    await save.run([...resumes.filter((resume) => resume.countryCode !== countryCode), added]);
    setCountryCode('');
    setRegionIds([]);
  });

  return (
    <div className="flex flex-col gap-2 rounded-md bg-slate-50 p-3">
      <span className="text-sm font-medium text-slate-700">Resumes for specific countries</span>
      <span className="text-xs text-slate-500">
        Used instead of the resume above for jobs in that country, or in the regions you pick.
      </span>
      {resumes.map((resume) => (
        <div key={resume.countryCode} className="flex items-center justify-between gap-2 text-sm">
          <span>
            {countryName(resume.countryCode)}
            {resume.regionIds && resume.regionIds.length > 0 && (
              <span className="text-slate-500"> · also {resume.regionIds.map(regionName).join(', ')}</span>
            )}
          </span>
          <Button
            variant={ButtonVariant.Ghost}
            busy={save.busy}
            onClick={() =>
              void save.run(resumes.filter((candidate) => candidate.countryCode !== resume.countryCode))
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <Label text="Country">
        <Select
          value={countryCode}
          choices={[CHOOSE_COUNTRY, ...COUNTRY_CHOICES.slice(1)]}
          onChange={setCountryCode}
        />
      </Label>
      {countryCode && (regions.data?.length ?? 0) > 0 && (
        <Label text="Also use it for jobs in">
          <MultiChoiceButtons
            label="Regions this resume covers"
            values={regionIds}
            choices={(regions.data ?? []).map((region) => ({ value: region.id, label: region.name }))}
            onChange={setRegionIds}
          />
        </Label>
      )}
      {countryCode && (
        <Label text={`Resume for ${countryName(countryCode)}`}>
          <input
            type="file"
            accept={RESUME_ACCEPT}
            onChange={(event) => event.target.files?.[0] && void upload.run(event.target.files[0])}
          />
        </Label>
      )}
      <ErrorText error={regions.error ?? save.error ?? upload.error} />
    </div>
  );
};
