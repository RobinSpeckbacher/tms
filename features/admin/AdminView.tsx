"use client";

import { useState } from "react";
import { cn } from "@/utils/cn";
import { DepartmentsTab } from "./DepartmentsTab";
import { TenantTab } from "./TenantTab";
import { UsersTab } from "./UsersTab";

const tabs = [
  { id: "abteilungen", label: "Abteilungen", Content: DepartmentsTab },
  { id: "benutzer", label: "Benutzer & Rechte", Content: UsersTab },
  { id: "firma", label: "Tenant-Einstellungen", Content: TenantTab },
];

export function AdminView() {
  const [activeId, setActiveId] = useState(tabs[0].id);
  const { Content } = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div role="tablist" className="mb-6 flex gap-6 border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === activeId}
            aria-controls="verwaltung-inhalt"
            onClick={() => setActiveId(tab.id)}
            className={cn(
              "-mb-px border-b-2 pb-3 text-sm font-medium transition-colors",
              tab.id === activeId
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="verwaltung-inhalt"
        aria-labelledby={`tab-${activeId}`}
      >
        <Content />
      </div>
    </div>
  );
}
