import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Asks before doing something, then says it's done or why it wasn't. */
export function ConfirmDialog({
  title,
  description,
  keepLabel,
  confirmLabel,
  doneMessage,
  action,
  onDone,
  onClose,
}: {
  title: string;
  description: string;
  keepLabel: string;
  confirmLabel: string;
  doneMessage: string;
  action: () => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
}) {
  const confirm = useMutation({
    mutationFn: action,
    onSuccess: () => {
      toast.success(doneMessage);
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
    // Also after a refusal: what's on the screen may be out of date.
    onSettled: onDone,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md"
          >
            {keepLabel}
          </button>
          <button
            type="button"
            onClick={() => confirm.mutate()}
            disabled={confirm.isPending}
            className="bg-primary text-on-primary rounded-lg px-4 py-2 font-label-md font-bold disabled:opacity-50"
          >
            {confirm.isPending ? "Saving…" : confirmLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
