import { DownloadButton } from "@/components/download-button";
import { getAccountantFile } from "@/lib/accountant-file.functions";

/** Works while the shop is offline too: the records are the owner's (R33). */
export function AccountantDownload({ shopId }: { shopId: string }) {
  return (
    <DownloadButton
      label="Download for your accountant"
      fileName="accountant-records.csv"
      emptyMessage="There are no records to download yet."
      load={() => getAccountantFile({ data: { shopId } })}
    />
  );
}
