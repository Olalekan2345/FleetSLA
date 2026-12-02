"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Select } from "@/components/ui";

function useSubmit(url: string) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  async function submit(body: unknown, reset: () => void) {
    setBusy(true);
    setError(null);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Failed");
    reset();
    router.refresh();
  }
  return { submit, error, busy };
}

export function AddMember() {
  const [wallet, setWallet] = React.useState("");
  const [role, setRole] = React.useState("FLEET_OPERATOR");
  const { submit, error, busy } = useSubmit("/api/orgs/members");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({ walletAddress: wallet, role }, () => setWallet(""));
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="min-w-72 flex-1">
        <Label>Wallet address</Label>
        <Input required value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" className="font-mono" />
      </div>
      <div>
        <Label>Role</Label>
        <Select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="ADMIN">Admin</option>
          <option value="OPERATIONS_MANAGER">Operations manager</option>
          <option value="FLEET_OPERATOR">Fleet operator</option>
          <option value="REVIEWER">Reviewer (read-only)</option>
        </Select>
      </div>
      <Button type="submit" disabled={busy}>
        Add member
      </Button>
      {error ? <p className="w-full text-xs text-bad-600">{error}</p> : null}
    </form>
  );
}

export function AddVehicle() {
  const [registration, setRegistration] = React.useState("");
  const [label, setLabel] = React.useState("");
  const { submit, error, busy } = useSubmit("/api/fleet/vehicles");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({ registration, label: label || undefined }, () => {
          setRegistration("");
          setLabel("");
        });
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div>
        <Label>Registration</Label>
        <Input required value={registration} onChange={(e) => setRegistration(e.target.value)} />
      </div>
      <div>
        <Label>Label</Label>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} />
      </div>
      <Button type="submit" variant="secondary" disabled={busy}>
        Add vehicle
      </Button>
      {error ? <p className="w-full text-xs text-bad-600">{error}</p> : null}
    </form>
  );
}

export function AddDriver() {
  const [name, setName] = React.useState("");
  const { submit, error, busy } = useSubmit("/api/fleet/drivers");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit({ name }, () => setName(""));
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div>
        <Label>Name</Label>
        <Input required value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Button type="submit" variant="secondary" disabled={busy}>
        Add driver
      </Button>
      {error ? <p className="w-full text-xs text-bad-600">{error}</p> : null}
    </form>
  );
}
