export enum ProfileSection {
  Facts = 'facts',
  Addresses = 'addresses',
  Skills = 'skills',
  Narratives = 'narratives',
  Answers = 'answers',
  Personas = 'personas',
  Regions = 'regions',
  Behaviour = 'behaviour',
  Resume = 'resume',
}

export const PROFILE_SECTION_PARAM = 'section';

export const PROFILE_TABS = [
  { id: ProfileSection.Facts, label: 'Facts' },
  { id: ProfileSection.Addresses, label: 'Addresses' },
  { id: ProfileSection.Skills, label: 'Skills' },
  { id: ProfileSection.Narratives, label: 'Stories' },
  { id: ProfileSection.Answers, label: 'Answer library' },
  { id: ProfileSection.Personas, label: 'Personas' },
  { id: ProfileSection.Regions, label: 'Regions' },
  { id: ProfileSection.Behaviour, label: 'Assistant behaviour' },
  { id: ProfileSection.Resume, label: 'Import resume' },
];
