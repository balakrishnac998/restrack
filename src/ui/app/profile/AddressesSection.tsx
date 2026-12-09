import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Address } from '@/shared/types/domain';
import { AddressEditor, AddressSummary, blankAddress } from '../../components/address';
import { Button, ButtonVariant, Card, Empty, ErrorText } from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const NEW_ADDRESS = 'new';

export const AddressesSection = () => {
  const addresses = useBackground('addresses/list', [DataTopic.Profile]);
  const [editing, setEditing] = useState<string>();
  const all = addresses.data ?? [];
  const sorted = [...all].sort((left, right) => Number(right.isDefault) - Number(left.isDefault));
  const close = () => {
    setEditing(undefined);
    addresses.reload();
  };

  const makeDefault = useAction(async (address: Address) => {
    await callBackground('addresses/save', { ...address, isDefault: true });
  });
  const remove = useAction(async (address: Address) => {
    if (window.confirm(`Delete the ${address.label || address.countryCode} address?`)) {
      await callBackground('addresses/delete', { id: address.id });
    }
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-slate-600">
          Save one address per country, with the phone number you use there. Forms are filled with the address
          for the job’s country, or your default address if you haven’t saved one for that country.
        </p>
        {editing !== NEW_ADDRESS && <Button onClick={() => setEditing(NEW_ADDRESS)}>Add address</Button>}
      </div>
      <ErrorText error={addresses.error ?? makeDefault.error ?? remove.error} />
      {editing === NEW_ADDRESS && (
        <Card title="New address">
          <AddressEditor initial={blankAddress('', all.length === 0)} onSaved={close} onCancel={close} />
        </Card>
      )}
      {all.length === 0 && editing !== NEW_ADDRESS && (
        <Empty>No addresses yet. Add the address where you live now; it becomes your default.</Empty>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {sorted.map((address) =>
          editing === address.id ? (
            <Card key={address.id} title="Edit address">
              <AddressEditor initial={address} onSaved={close} onCancel={close} />
            </Card>
          ) : (
            <Card key={address.id}>
              <AddressSummary address={address} />
              <div className="mt-3 flex gap-1">
                <Button variant={ButtonVariant.Ghost} onClick={() => setEditing(address.id)}>
                  Edit
                </Button>
                {!address.isDefault && (
                  <Button variant={ButtonVariant.Ghost} onClick={() => void makeDefault.run(address)}>
                    Set as default
                  </Button>
                )}
                <Button variant={ButtonVariant.Ghost} onClick={() => void remove.run(address)}>
                  Delete
                </Button>
              </div>
            </Card>
          ),
        )}
      </div>
    </div>
  );
};
