import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { AddSomeone } from "@/components/add-someone";
import { usePlanIncrease } from "@/components/plan-increase-dialog";
import { listShopProviders, updateProvider } from "@/lib/owner.functions";

const inputCls =
  "w-full bg-surface-container border border-border-subtle rounded p-2 text-on-surface focus:border-primary focus:outline-none font-body-md text-body-md";
const smallButtonCls =
  "text-label-sm border border-border-subtle px-3 py-1.5 rounded hover:border-primary transition disabled:opacity-60";

type AskFirst = ReturnType<typeof usePlanIncrease>["ask"];
type Provider = Awaited<ReturnType<typeof listShopProviders>>[number];

/** The people customers can book at one shop. */
export function TeamPanel({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["owner", "providers", shopId] as const;
  const { data: providers, error } = useQuery({
    queryKey,
    queryFn: () => listShopProviders({ data: { shopId } }),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ["owner", "shops"] });
    queryClient.invalidateQueries({ queryKey: ["public"] });
    queryClient.invalidateQueries({ queryKey: ["owner", "billing", shopId] });
  };
  const takingBookings = (providers ?? []).filter((p) => p.is_active).length;
  const { ask, dialog } = usePlanIncrease(shopId, takingBookings);

  return (
    <section className="bg-surface border border-border-subtle rounded-xl p-6 shadow-sm max-w-2xl">
      <h2 className="font-headline-md text-[20px] font-semibold text-on-surface">Team</h2>
      <p className="text-on-surface-variant text-body-md mt-1 mb-4">
        The people customers can book. The shop takes as many appointments at once as it has
        providers taking bookings.
      </p>
      {error && <p className="text-error text-body-md">{error.message}</p>}
      {providers && (
        <ul className="flex flex-col divide-y divide-border-subtle mb-6">
          {providers.map((provider) => (
            <ProviderRow key={provider.id} provider={provider} onSaved={refresh} askFirst={ask} />
          ))}
        </ul>
      )}
      {/* Only once the team is known: the question about the new total depends on it. */}
      {providers && <AddSomeone shopId={shopId} onAdded={refresh} askFirst={ask} />}
      {dialog}
    </section>
  );
}

function ProviderRow({
  provider,
  onSaved,
  askFirst,
}: {
  provider: Provider;
  onSaved: () => void;
  askFirst: AskFirst;
}) {
  const [newName, setNewName] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (fields: { displayName?: string; isActive?: boolean; agreedBarbers?: number }) =>
      updateProvider({ data: { providerId: provider.id, ...fields } }),
    onSuccess: () => {
      toast.success("Team updated.");
      setNewName(null);
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const name = provider.display_name;

  if (newName !== null) {
    return (
      <li className="py-4">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ displayName: newName });
          }}
        >
          <input
            required
            minLength={2}
            maxLength={80}
            aria-label={`New name for ${name}`}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className={`${inputCls} flex-1 min-w-[180px]`}
          />
          <button type="submit" disabled={save.isPending} className={smallButtonCls}>
            Save
          </button>
          <button type="button" onClick={() => setNewName(null)} className={smallButtonCls}>
            Keep name
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className="py-4 flex flex-wrap items-center justify-between gap-3">
      <p className="font-label-md text-label-md text-on-surface">
        {name}
        {!provider.is_active && (
          <span className="ml-2 text-label-sm text-on-surface-variant">(not taking bookings)</span>
        )}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`Rename ${name}`}
          onClick={() => setNewName(name)}
          className={smallButtonCls}
        >
          Rename
        </button>
        <button
          type="button"
          aria-label={`${provider.is_active ? "Stop bookings" : "Take bookings"} for ${name}`}
          disabled={save.isPending}
          onClick={() =>
            provider.is_active
              ? save.mutate({ isActive: false })
              : askFirst(name, (agreedBarbers) => save.mutate({ isActive: true, agreedBarbers }))
          }
          className={smallButtonCls}
        >
          {provider.is_active ? "Stop bookings" : "Take bookings"}
        </button>
      </div>
    </li>
  );
}
