import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { useShopData } from "@/hooks/use-shop-data";

/** A browser may still read the file after the click, as Chrome on an iPhone might (not proven). */
const KEEP_FILE_MS = 60_000;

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
  const { isSample } = useShopData();
  const savedName = isSample ? `sample-${fileName}` : fileName;
  const download = useMutation({
    mutationFn: load,
    onSuccess: ({ csv, count }) => {
      if (count === 0) {
        toast.info(emptyMessage);
        return;
      }
      saveFile(csv, savedName);
      // Some browsers save without a sign, or ask where in a window that's easy to miss.
      toast.success(`Your file is ready: ${savedName}`, {
        description: isSample ? "This is a demo, so the file has made-up numbers." : undefined,
      });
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
      {/* Both take up room, so the buttons beside it never move under a second click. */}
      <span className="grid text-center *:[grid-area:1/1]">
        <span className={download.isPending ? "invisible" : ""}>{label}</span>
        <span className={download.isPending ? "" : "invisible"}>Preparing…</span>
      </span>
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
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FILE_MS);
}
