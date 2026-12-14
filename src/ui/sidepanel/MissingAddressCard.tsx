import { useState } from 'react';
import { AppRoute } from '@/shared/constants/app';
import { factDefinitionFor } from '@/shared/constants/facts';
import { DataTopic } from '@/shared/messaging/contracts';
import type { FillPlanItem } from '@/shared/types/fill';
import { GeographyResolver } from '@/core/geography/GeographyResolver';
import { AddressBook } from '@/core/profile/AddressBook';
import { AddressEditor, AddressSummary, blankAddress } from '../components/address';
import { countryName } from '../components/domain';
import { Button, ButtonVariant, Card, ErrorText } from '../components/primitives';
import { useBackground } from '../lib/hooks';
import { openAppPage } from '../lib/navigation';
import { PROFILE_SECTION_PARAM, ProfileSection } from '../app/profile/sections';

enum EditMode {
  None = 'none',
  Current = 'current',
  New = 'new',
}

export const MissingAddressCard = ({
  items,
  countryCode,
  onSaved,
}: {
  items: readonly FillPlanItem[];
  countryCode: string | undefined;
  onSaved: () => void;
}) => {
  const addresses = useBackground('addresses/list', [DataTopic.Profile]);
  const [mode, setMode] = useState(EditMode.None);
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const all = addresses.data ?? [];
  const book = new AddressBook(
    all,
    countryCode,
    GeographyResolver.regionIdsFor(regions.data ?? [], countryCode),
  );
  const current = book.current();
  const hasJobCountryAddress = book.forCountry() !== undefined;
  const fields = [...new Set(items.map((item) => item.factKey && factDefinitionFor(item.factKey).label))]
    .filter(Boolean)
    .join(', ');
  const saved = () => {
    setMode(EditMode.None);
    onSaved();
  };

  const body = () => {
    if (addresses.data && !current) {
      return <AddressEditor initial={blankAddress(countryCode ?? '', true)} onSaved={saved} />;
    }
    const cancel = () => setMode(EditMode.None);
    if (mode === EditMode.Current && current) {
      return <AddressEditor initial={current} onSaved={saved} onCancel={cancel} />;
    }
    if (mode === EditMode.New) {
      return <AddressEditor initial={blankAddress(countryCode)} onSaved={saved} onCancel={cancel} />;
    }
    return (
      current && (
        <div className="flex flex-col gap-2">
          <AddressSummary address={current} />
          <div className="flex flex-wrap gap-1">
            <Button variant={ButtonVariant.Secondary} onClick={() => setMode(EditMode.Current)}>
              Complete this address
            </Button>
            {countryCode && !hasJobCountryAddress && (
              <Button variant={ButtonVariant.Ghost} onClick={() => setMode(EditMode.New)}>
                Add a {countryName(countryCode)} address
              </Button>
            )}
            <Button
              variant={ButtonVariant.Ghost}
              onClick={() =>
                openAppPage(AppRoute.Profile, `${PROFILE_SECTION_PARAM}=${ProfileSection.Addresses}`)
              }
            >
              Manage addresses
            </Button>
          </div>
        </div>
      )
    );
  };

  return (
    <Card title="Your address">
      <p className="mb-2 text-xs text-amber-700">This form asks for: {fields}.</p>
      <ErrorText error={addresses.error} />
      {body()}
    </Card>
  );
};
