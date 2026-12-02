import { PageHeader } from "@/components/ui";
import { SlaBuilder } from "./builder";

export const metadata = { title: "Create SLA" };

export default function NewSlaPage() {
  return (
    <>
      <PageHeader
        eyebrow="SLAs"
        title="Create a service level agreement"
        description="Define what the carrier must achieve, how each condition is measured, and what happens if it is not met. The carrier reviews and accepts these exact terms from their own wallet."
      />
      <SlaBuilder />
    </>
  );
}
