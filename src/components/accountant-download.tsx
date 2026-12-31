import { DownloadButton } from "@/components/download-button";
import { useShopData } from "@/hooks/use-shop-data";

/** Works while the shop is offline too: the records are the owner's (R33). */
export function AccountantDownload({ shopId }: { shopId: string }) {
  const shopData = useShopData();
  return (
    <DownloadButton
      label="Download for your accountant"
      fileName="accountant-records.csv"
      emptyMessage="There are no records to download yet."
      load={() => shopData.getAccountantFile({ data: { shopId } })}
    />
  );
}
