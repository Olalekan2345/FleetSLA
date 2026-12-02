"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function Tabs({ tabs, initial }: { tabs: { id: string; label: React.ReactNode; content: React.ReactNode }[]; initial?: string }) {
  const hash = React.useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const [selected, setActive] = React.useState<string | null>(null);
  const active = selected ?? (tabs.some((t) => t.id === hash) ? hash : (initial ?? tabs[0]?.id));
  return (
    <div>
      <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active === t.id}
            onClick={() => {
              setActive(t.id);
              history.replaceState(null, "", `#${t.id}`);
            }}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active === t.id ? "border-navy-700 text-navy-800" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" hidden={active !== t.id}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
