import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

/** Asks the server for a CSV file and saves it on the owner's device. */
export function DownloadButton({
  label,
  fileName,
  emptyMessage,
  load,
}: {
  label: string;
  fileName: string;
  emptyMessage: string;
  load: () => Promise<{ csv: string; count: number }>;
}) {
  const download = useMutation({
    mutationFn: load,
    onSuccess: ({ csv, count }) => {
      if (count === 0) {
        toast.info(emptyMessage);
        return;
      }
      saveFile(csv, fileName);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <button
      type="button"
      onClick={() => download.mutate()}
      disabled={download.isPending}
      className="bg-surface border border-border-subtle text-on-surface rounded-lg px-4 py-2 hover:border-primary transition-colors font-label-md disabled:opacity-60"
    >
      {download.isPending ? "Preparing…" : label}
    </button>
  );
}

function saveFile(text: string, name: string) {
  // The byte order mark tells Excel the file is UTF-8, so accented names survive.
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
