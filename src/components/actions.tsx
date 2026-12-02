"use client";
/** Thin client wrappers so server pages can render chain actions declaratively. */
import * as React from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { ChainAction, prepareFrom } from "@/components/chain-action";

export function GetChainAction({ url, label, variant, confirmText, disabled }: { url: string; label: string; variant?: "primary" | "secondary" | "danger"; confirmText?: string; disabled?: boolean }) {
  return <ChainAction label={label} variant={variant} confirmText={confirmText} disabled={disabled} prepare={prepareFrom(url)} />;
}

export function PostChainAction({ url, body, label, variant, confirmText, disabled }: { url: string; body: unknown; label: string; variant?: "primary" | "secondary" | "danger"; confirmText?: string; disabled?: boolean }) {
  const key = React.useMemo(() => `act-${crypto.randomUUID().replace(/-/g, "")}`, []);
  return (
    <ChainAction
      label={label}
      variant={variant}
      confirmText={confirmText}
      disabled={disabled}
      prepare={prepareFrom(url, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(body) })}
    />
  );
}

export function SyncButton({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch(url).catch(() => undefined);
        setBusy(false);
        router.refresh();
      }}
    >
      <RefreshCw className={busy ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh from GenLayer
    </Button>
  );
}
