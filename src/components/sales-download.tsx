import { DownloadButton } from "@/components/download-button";
import { downloadSales } from "@/lib/daily-totals.functions";

/** Works while the shop is offline too: the records are the owner's (R32). */
export function SalesDownload({ shopId }: { shopId: string }) {
  return (
    <DownloadButton
      label="Download sales"
      fileName="sales.csv"
      emptyMessage="There are no sales to download yet."
      load={() => downloadSales({ data: { shopId } })}
    />
  );
}
