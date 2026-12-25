import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { downloadSales } from "@/lib/daily-totals.functions";

/** Works while the shop is offline too: the records are the owner's (R32). */
export function SalesDownload({ shopId }: { shopId: string }) {
  const download = useMutation({
    mutationFn: () => downloadSales({ data: { shopId } }),
    onSuccess: ({ csv, count }) => {
      if (count === 0) {
        toast.info("There are no sales to download yet.");
        return;
      }
      saveFile(csv, "sales.csv");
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
      {download.isPending ? "Preparing…" : "Download sales"}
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
