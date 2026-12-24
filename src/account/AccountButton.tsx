import { useEffect, useRef } from "react";
import { getDisplayName } from "../online/firebase";
import { configured } from "./dexo-account-config.js";
import { fillRecord } from "./results";
import { loadAccount } from "./useAccount";

export function AccountButton({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!configured) return;
    let off = () => {};
    let gone = false;
    void loadAccount()
      .then((m) => {
        if (gone || !ref.current) return;
        off = m.mountAccount(ref.current, {
          why: "Keep your name and wins on every device.",
          suggest: () => getDisplayName().replace(/\W/g, "").slice(0, 20),
          extra: fillRecord,
        });
      })
      .catch(() => {});
    return () => {
      gone = true;
      off();
    };
  }, []);
  return configured ? <div ref={ref} className={className} /> : null;
}
