import { useRef } from "react";
import { fillRecord } from "./results";
import { useAccountModule } from "./useAccount";

export function AccountButton({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useAccountModule((m) =>
    m.mountAccount(ref.current!, {
      why: "Keep your name and wins on every device.",
      extra: fillRecord,
    }),
  );
  return <div ref={ref} className={className} />;
}
