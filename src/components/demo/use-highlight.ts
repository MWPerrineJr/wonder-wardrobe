import { useEffect, useState } from "react";

import { countUp } from "@/components/demo/count-up";
import { prefersStill, whenOnPage } from "@/hooks/use-guided-tour";

/** Marks the part a note is about. Notes in the same part keep the mark, so it moves only once. */
export function useHighlight(at: string) {
  const [part, setPart] = useState<HTMLElement | null>(null);
  useEffect(() => whenOnPage(at, (target) => setPart(target.closest("section") ?? target)), [at]);
  useEffect(() => {
    if (!part) return undefined;
    part.dataset["tourStop"] = "";
    const stopCounting = prefersStill() ? null : countUp(part);
    return () => {
      stopCounting?.();
      delete part.dataset["tourStop"];
    };
  }, [part]);
}
