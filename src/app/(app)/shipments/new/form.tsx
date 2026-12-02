"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button, Callout, Card, CardBody, Hint, Input, Label, Select, Textarea } from "@/components/ui";

interface Props {
  slas: { id: string; name: string; origin: string | null; destination: string | null }[];
  vehicles: { id: string; registration: string; label: string | null }[];
  drivers: { id: string; name: string }[];
  initialSla?: string;
}

export function NewShipmentForm({ slas, vehicles, drivers, initialSla }: Props) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const key = React.useMemo(() => `shp-${crypto.randomUUID().replace(/-/g, "")}`, []);
  const { register, handleSubmit, formState } = useForm({
    defaultValues: { slaId: initialSla && slas.some((s) => s.id === initialSla) ? initialSla : slas[0].id, reference: "", origin: "", destination: "", scheduledPickup: "", scheduledDelivery: "", vehicleId: "", driverId: "", cargoDescription: "" },
  });
  async function onSubmit(v: Record<string, string>) {
    setError(null);
    const body = {
      ...v,
      scheduledPickup: v.scheduledPickup ? new Date(v.scheduledPickup).toISOString() : null,
      scheduledDelivery: v.scheduledDelivery ? new Date(v.scheduledDelivery).toISOString() : null,
      vehicleId: v.vehicleId || null,
      driverId: v.driverId || null,
    };
    const res = await fetch("/api/shipments", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "Could not create shipment");
    router.push(`/shipments/${data.id}`);
  }
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card>
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {error ? (
            <div className="md:col-span-2">
              <Callout tone="bad">{error}</Callout>
            </div>
          ) : null}
          <div className="md:col-span-2">
            <Label htmlFor="sla">SLA</Label>
            <Select id="sla" {...register("slaId")}>
              {slas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="ref">Your reference</Label>
            <Input id="ref" {...register("reference")} placeholder="PO / load number" />
          </div>
          <div />
          <div>
            <Label htmlFor="o">Origin (defaults to SLA)</Label>
            <Input id="o" {...register("origin")} />
          </div>
          <div>
            <Label htmlFor="d">Destination (defaults to SLA)</Label>
            <Input id="d" {...register("destination")} />
          </div>
          <div>
            <Label htmlFor="sp">Scheduled pickup</Label>
            <Input id="sp" type="datetime-local" {...register("scheduledPickup")} />
          </div>
          <div>
            <Label htmlFor="sd">Scheduled delivery</Label>
            <Input id="sd" type="datetime-local" {...register("scheduledDelivery")} />
          </div>
          <div>
            <Label htmlFor="v">Vehicle</Label>
            <Select id="v" {...register("vehicleId")}>
              <option value="">Not assigned</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registration}
                  {v.label ? ` — ${v.label}` : ""}
                </option>
              ))}
            </Select>
            {vehicles.length === 0 ? <Hint>Add vehicles in Settings → Fleet.</Hint> : null}
          </div>
          <div>
            <Label htmlFor="dr">Driver</Label>
            <Select id="dr" {...register("driverId")}>
              <option value="">Not assigned</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Hint>Driver details stay private in FleetSLA and are never sent on-chain.</Hint>
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="cargo">Cargo description</Label>
            <Textarea id="cargo" {...register("cargoDescription")} />
            <Hint>Committed to on-chain only as part of the manifest hash.</Hint>
          </div>
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" disabled={formState.isSubmitting}>
              Create shipment
            </Button>
          </div>
        </CardBody>
      </Card>
    </form>
  );
}
