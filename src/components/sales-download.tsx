import { DownloadButton } from "@/components/download-button";
import { useShopData } from "@/hooks/use-shop-data";

/** Works while the shop is offline too: the records are the owner's (R32). */
export function SalesDownload({ shopId }: { shopId: string }) {
  const shopData = useShopData();
  return (
    <DownloadButton
      label="Download sales"
      fileName="sales.csv"
      emptyMessage="There are no sales to download yet."
      load={() => shopData.downloadSales({ data: { shopId } })}
    />
  );
}
