import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { createProvider, listShopProviders, updateProvider } from "@/lib/owner.functions";

const inputCls =
  "w-full bg-surface-container border border-border-subtle rounded p-2 text-on-surface focus:border-primary focus:outline-none font-body-md text-body-md";
const smallButtonCls =
  "text-label-sm border border-border-subtle px-3 py-1.5 rounded hover:border-primary transition disabled:opacity-60";

type Barber = Awaited<ReturnType<typeof listShopProviders>>[number];

/** The shop's one barber (spec R7). Former ones only show while nobody takes bookings. */
export function BarberPanel({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["owner", "providers", shopId] as const;
  const { data: barbers, error } = useQuery({
    queryKey,
    queryFn: () => listShopProviders({ data: { shopId } }),
  });
  const active = barbers?.find((b) => b.is_active);
  // With nobody taking bookings, only the owner knows which of them is starting again.
  const shown = active ? [active] : (barbers ?? []);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ["owner", "shops"] });
    queryClient.invalidateQueries({ queryKey: ["public"] });
  };

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm max-w-2xl">
      <h2 className="font-headline-md text-[20px] font-semibold text-on-surface">Your profile</h2>
      <p className="text-on-surface-variant text-body-md mt-1 mb-4">
        The name customers see when they book with you.
      </p>
      {error && <p className="text-error text-body-md">{error.message}</p>}
      <div className="flex flex-col gap-4">
        {shown.map((barber) => (
          <BarberRow key={barber.id} barber={barber} onSaved={refresh} />
        ))}
      </div>
      {barbers?.length === 0 && <FirstName shopId={shopId} onSaved={refresh} />}
    </section>
  );
}

function BarberRow({ barber, onSaved }: { barber: Barber; onSaved: () => void }) {
  const [renaming, setRenaming] = useState(false);
  const save = useMutation({
    mutationFn: (fields: { displayName?: string; isActive?: boolean }) =>
      updateProvider({ data: { providerId: barber.id, ...fields } }),
    onSuccess: () => {
      toast.success("Profile updated.");
      setRenaming(false);
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (renaming) {
    return (
      <NameForm
        label="New name"
        startsAs={barber.display_name}
        saving={save.isPending}
        onSave={(displayName) => save.mutate({ displayName })}
        onCancel={() => setRenaming(false)}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="font-label-md text-label-md text-on-surface">
        {barber.display_name}
        {!barber.is_active && (
          <span className="ml-2 text-label-sm text-on-surface-variant">(not taking bookings)</span>
        )}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Rename ${barber.display_name}`}
          onClick={() => setRenaming(true)}
          className={smallButtonCls}
        >
          Rename
        </button>
        <button
          type="button"
          aria-label={`${barber.is_active ? "Stop bookings" : "Take bookings"} for ${barber.display_name}`}
          disabled={save.isPending}
          onClick={() => save.mutate({ isActive: !barber.is_active })}
          className={smallButtonCls}
        >
          {barber.is_active ? "Stop bookings" : "Take bookings"}
        </button>
      </div>
    </div>
  );
}

/** Only when creating the shop couldn't save its barber. */
function FirstName({ shopId, onSaved }: { shopId: string; onSaved: () => void }) {
  const add = useMutation({
    mutationFn: (displayName: string) => createProvider({ data: { shopId, displayName } }),
    onSuccess: () => {
      toast.success("You can take bookings now.");
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <NameForm
      label="Your name, as customers will see it"
      startsAs=""
      saving={add.isPending}
      onSave={(name) => add.mutate(name)}
    />
  );
}

function NameForm({
  label,
  startsAs,
  saving,
  onSave,
  onCancel,
}: {
  label: string;
  startsAs: string;
  saving: boolean;
  onSave: (name: string) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(startsAs);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name);
      }}
    >
      <label className="flex flex-col gap-1 flex-1 min-w-[180px]">
        <span className="font-label-md text-label-md text-on-surface-variant">{label}</span>
        <input
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputCls}
        />
      </label>
      <button type="submit" disabled={saving} className={smallButtonCls}>
        Save
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className={smallButtonCls}>
          Keep name
        </button>
      )}
    </form>
  );
}
