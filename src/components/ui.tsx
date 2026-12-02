import * as React from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ Button */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
  {
    variants: {
      variant: {
        primary: "bg-navy-800 text-white hover:bg-navy-700 shadow-sm",
        secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-sm",
        ghost: "text-slate-700 hover:bg-slate-100",
        danger: "bg-bad-600 text-white hover:bg-bad-700",
        link: "text-navy-700 underline-offset-4 hover:underline px-0",
      },
      size: { sm: "h-8 px-3 text-xs", md: "h-9 px-4", lg: "h-10 px-5" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
));
Button.displayName = "Button";

export function ButtonLink({ href, variant, size, className, children }: { href: string; children: React.ReactNode; className?: string } & VariantProps<typeof buttonVariants>) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant, size }), className)}>
      {children}
    </Link>
  );
}

/* -------------------------------------------------------------------- Card */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-slate-200 bg-white shadow-xs", className)} {...props} />;
}

export function CardHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4", className)}>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {description ? <p className="mt-0.5 text-sm text-slate-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

/* ------------------------------------------------------------------- Badge */
const toneClasses = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  ok: "bg-ok-50 text-ok-700 ring-green-200",
  warn: "bg-warn-50 text-warn-700 ring-amber-200",
  bad: "bg-bad-50 text-bad-700 ring-red-200",
  info: "bg-info-50 text-info-700 ring-blue-200",
  navy: "bg-navy-50 text-navy-800 ring-navy-100",
} as const;
export type Tone = keyof typeof toneClasses;

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", toneClasses[tone], className)}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  // generic
  ACTIVE: "ok",
  PASS: "ok",
  COMPLIANT: "ok",
  FINALIZED: "navy",
  RESOLVED: "ok",
  REGISTERED_ON_CHAIN: "ok",
  SETTLED: "ok",
  DECIDED: "ok",
  // pending
  DRAFT: "neutral",
  PROPOSED: "warn",
  CREATED: "info",
  IN_TRANSIT: "info",
  DELIVERED: "info",
  EVIDENCE_LOCKED: "navy",
  PENDING_ADJUDICATION: "warn",
  REQUESTED: "warn",
  CONSENSUS_PENDING: "warn",
  HASH_VERIFIED: "info",
  RECEIVED: "neutral",
  NOT_EVALUATED: "neutral",
  PENDING: "warn",
  READY: "info",
  NOT_CONFIGURED: "neutral",
  // bad
  FAIL: "bad",
  BREACH: "bad",
  PARTIAL_BREACH: "warn",
  INSUFFICIENT_EVIDENCE: "warn",
  DISPUTED: "bad",
  FAILED: "bad",
  REJECTED: "bad",
  UNDETERMINED: "bad",
  CANCELLED: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  PASS: "Pass",
  FAIL: "Fail",
  COMPLIANT: "Compliant",
  BREACH: "Breach",
  PARTIAL_BREACH: "Partial breach",
  INSUFFICIENT_EVIDENCE: "Insufficient evidence",
  NOT_EVALUATED: "Not evaluated",
  PENDING_ADJUDICATION: "Pending adjudication",
  EVIDENCE_LOCKED: "Evidence locked",
  IN_TRANSIT: "In transit",
  REGISTERED_ON_CHAIN: "Registered",
  HASH_VERIFIED: "Hash verified",
  CONSENSUS_PENDING: "Consensus pending",
  NOT_CONFIGURED: "Not configured",
  PROPOSED: "Awaiting acceptance",
};

export function StatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  if (!status) return <Badge className={className}>—</Badge>;
  const label = STATUS_LABEL[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
  return (
    <Badge tone={STATUS_TONE[status] ?? "neutral"} className={className}>
      {label}
    </Badge>
  );
}

/* ------------------------------------------------------------------- Table */
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500", className)} {...props} />;
}
export function Td({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b border-slate-100 px-4 py-3 align-top text-slate-700", className)} {...props} />;
}

/* ------------------------------------------------------------------- Forms */
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1 block text-sm font-medium text-slate-700", className)} {...props} />;
}
const field = "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-navy-600 focus:outline-none focus:ring-1 focus:ring-navy-600 disabled:bg-slate-50";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(field, className)} {...props} />
));
Input.displayName = "Input";
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(field, "min-h-20", className)} {...props} />
));
Textarea.displayName = "Textarea";
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...props }, ref) => (
  <select ref={ref} className={cn(field, "pr-8", className)} {...props} />
));
Select.displayName = "Select";

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-bad-600">{message}</p>;
}
export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-slate-500">{children}</p>;
}

/* -------------------------------------------------------------- Page parts */
export function PageHeader({ title, description, actions, eyebrow }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{eyebrow}</div> : null}
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-sm text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon ? <div className="mb-3 rounded-full bg-navy-50 p-3 text-navy-700">{icon}</div> : null}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function KeyValue({ items, className }: { items: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</dt>
          <dd className="mt-0.5 break-words text-sm text-slate-800">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Mono({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-xs text-slate-700", className)}>{children}</span>;
}

export function Callout({ tone = "info", title, children }: { tone?: Tone; title?: React.ReactNode; children: React.ReactNode }) {
  const map: Record<Tone, string> = {
    info: "border-blue-200 bg-info-50 text-info-700",
    warn: "border-amber-200 bg-warn-50 text-warn-700",
    bad: "border-red-200 bg-bad-50 text-bad-700",
    ok: "border-green-200 bg-ok-50 text-ok-700",
    neutral: "border-slate-200 bg-slate-50 text-slate-700",
    navy: "border-navy-100 bg-navy-50 text-navy-800",
  };
  return (
    <div className={cn("rounded-md border px-4 py-3 text-sm", map[tone])}>
      {title ? <div className="mb-0.5 font-semibold">{title}</div> : null}
      <div>{children}</div>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="tabular mt-1 text-2xl font-semibold text-slate-900">{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
    </Card>
  );
}
