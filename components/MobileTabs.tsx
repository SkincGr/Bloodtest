"use client";
import { useState } from "react";

// The two tabs of the mobile page: Μετ Βάρους (filters + table) and Νέα Μέτρηση (the form of /weight/new).
// Both panels stay mounted, so what was typed in one is kept while looking at the other.
export default function MobileTabs({ weight, add }: { weight: React.ReactNode; add: React.ReactNode }) {
  const [tab, setTab] = useState<"weight" | "new">("weight");
  const tabs = [["weight", "Μετ Βάρους"], ["new", "Νέα Μέτρηση"]] as const;
  return (
    <>
      <div className="examtabs mobiletabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`mtab-${id}`} aria-selected={tab === id} aria-controls={`mpane-${id}`}
            className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="mpane-weight" aria-labelledby="mtab-weight" hidden={tab !== "weight"} className="examtabpane">{weight}</div>
      <div role="tabpanel" id="mpane-new" aria-labelledby="mtab-new" hidden={tab !== "new"} className="examtabpane">{add}</div>
    </>
  );
}
