import type { ReactNode } from "react";
import { toast } from "sonner";

/** In place of a link to something the demo doesn't have: it says what a real shop's would open. */
export function SampleButton(props: { opens: string; className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      className={props.className}
      onClick={() => toast(`In your own shop, this opens ${props.opens}.`)}
    >
      {props.children}
    </button>
  );
}
