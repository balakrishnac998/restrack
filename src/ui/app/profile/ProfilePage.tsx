import { AppRoute } from '@/shared/constants/app';
import { Tabs } from '../../components/primitives';
import { navigate } from '../../lib/navigation';
import { AddressesSection } from './AddressesSection';
import { AnswersSection } from './AnswersSection';
import { BehaviourSection } from './BehaviourSection';
import { FactsSection } from './FactsSection';
import { NarrativesSection } from './NarrativesSection';
import { PersonasSection } from './PersonasSection';
import { RegionsSection } from './RegionsSection';
import { SkillsSection } from './SkillsSection';
import { ResumeImportSection } from './ResumeImportSection';
import { PROFILE_SECTION_PARAM, PROFILE_TABS, ProfileSection } from './sections';

const SECTIONS = new Set<string>(Object.values(ProfileSection));

export const ProfilePage = ({ params }: { params: URLSearchParams }) => {
  const requested = params.get(PROFILE_SECTION_PARAM) ?? '';
  const section = SECTIONS.has(requested) ? (requested as ProfileSection) : ProfileSection.Facts;
  return (
    <div className="flex flex-col gap-4">
      <Tabs
        tabs={PROFILE_TABS}
        active={section}
        onChange={(next) => navigate(AppRoute.Profile, `${PROFILE_SECTION_PARAM}=${next}`)}
      />
      {section === ProfileSection.Facts && <FactsSection />}
      {section === ProfileSection.Addresses && <AddressesSection />}
      {section === ProfileSection.Skills && <SkillsSection />}
      {section === ProfileSection.Narratives && <NarrativesSection />}
      {section === ProfileSection.Answers && <AnswersSection />}
      {section === ProfileSection.Personas && <PersonasSection />}
      {section === ProfileSection.Regions && <RegionsSection />}
      {section === ProfileSection.Behaviour && <BehaviourSection />}
      {section === ProfileSection.Resume && <ResumeImportSection />}
    </div>
  );
};
