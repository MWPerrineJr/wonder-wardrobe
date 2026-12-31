import QRCode from "qrcode";
import { useEffect, useState } from "react";

const CODE_SIZE = 220;

/** A code to scan. Always dark on white, because some cameras can't read it the other way round. */
export function ScanCode({ url, label }: { url: string; label: string }) {
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    // The old code must not stay up while the new one is drawn.
    setImage(null);
    setFailed(false);
    QRCode.toDataURL(url, {
      width: CODE_SIZE,
      margin: 1,
      color: { dark: "#1C1917", light: "#FFFFFF" },
    }).then(
      (drawn) => current && setImage(drawn),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [url]);

  return (
    <div
      className="bg-white p-3 rounded-lg border border-border-subtle"
      style={{ width: CODE_SIZE + 26, height: CODE_SIZE + 26 }}
    >
      {image && <img src={image} width={CODE_SIZE} height={CODE_SIZE} alt={label} />}
      {failed && <p className="text-black">The code couldn&apos;t be drawn. Use the link.</p>}
    </div>
  );
}
