import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import type { usePlanIncrease } from "@/components/plan-increase-dialog";
import { createBoothInvite } from "@/lib/booth-links.functions";
import { createProvider } from "@/lib/owner.functions";

const inputCls =
  "w-full bg-surface-container border border-border-subtle rounded p-2 text-on-surface focus:border-primary focus:outline-none font-body-md text-body-md";
const primaryButtonCls =
  "bg-primary text-on-primary font-label-md text-label-md px-4 py-2 rounded-lg font-bold hover:bg-primary/90 transition disabled:opacity-60";

const KINDS = [
  {
    id: "works-here",
    label: "Works for the shop",
    note: "Clients book them on your page, and the shop takes the payment.",
  },
  {
    id: "rents",
    label: "Rents a booth",
    note: "They run their own shop with their own plan, clients and payments. Your page links to theirs.",
  },
] as const;

type AskFirst = ReturnType<typeof usePlanIncrease>["ask"];

/** The owner says who someone is before adding them: it decides whose clients and money they are. */
export function AddSomeone({
  shopId,
  onAdded,
  askFirst,
}: {
  shopId: string;
  onAdded: () => void;
  askFirst: AskFirst;
}) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("works-here");
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-3">
        <legend className="font-label-md text-label-md font-semibold text-on-surface mb-2">
          Add someone
        </legend>
        {KINDS.map(({ id, label, note }) => (
          <div key={id} className="flex items-start gap-3">
            <input
              type="radio"
              name="kind"
              id={`add-${id}`}
              aria-describedby={`add-${id}-note`}
              checked={kind === id}
              onChange={() => setKind(id)}
              className="accent-primary mt-1"
            />
            <div>
              <label htmlFor={`add-${id}`} className="text-body-md text-on-surface">
                {label}
              </label>
              <p id={`add-${id}-note`} className="text-label-sm text-on-surface-variant">
                {note}
              </p>
            </div>
          </div>
        ))}
      </fieldset>
      {kind === "works-here" ? (
        <AddProviderForm shopId={shopId} onSaved={onAdded} askFirst={askFirst} />
      ) : (
        <MakeInvite shopId={shopId} />
      )}
    </div>
  );
}

function AddProviderForm({
  shopId,
  onSaved,
  askFirst,
}: {
  shopId: string;
  onSaved: () => void;
  askFirst: AskFirst;
}) {
  const [name, setName] = useState("");
  const add = useMutation({
    mutationFn: (agreedBarbers?: number) =>
      createProvider({ data: { shopId, displayName: name, agreedBarbers } }),
    onSuccess: (saved) => {
      toast.success(`${saved.display_name} added.`);
      setName("");
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void askFirst(name, (agreedBarbers) => add.mutate(agreedBarbers));
      }}
    >
      <label className="flex flex-col gap-1 flex-1 min-w-[180px]">
        <span className="font-label-md text-label-md text-on-surface-variant">Provider name</span>
        <input
          required
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputCls}
        />
      </label>
      <button type="submit" disabled={add.isPending} className={primaryButtonCls}>
        {add.isPending ? "Adding…" : "Add provider"}
      </button>
    </form>
  );
}

function MakeInvite({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: () => createBoothInvite({ data: { shopId } }),
    onSuccess: () => {
      toast.success("Invite made. Copy the link below and send it to them.");
      queryClient.invalidateQueries({ queryKey: ["owner", "booth-links", shopId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <button
      type="button"
      disabled={invite.isPending}
      onClick={() => invite.mutate()}
      className={`${primaryButtonCls} self-start`}
    >
      {invite.isPending ? "Making…" : "Make an invite link"}
    </button>
  );
}
