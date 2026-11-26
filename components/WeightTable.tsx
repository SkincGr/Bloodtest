"use client";
import { useState } from "react";
import { CHANGE_LEVELS, changeLevel } from "@/lib/weightUnit";

export type WeightRow = {
  label: string; // the week / month / ... of the row
  value: number; // kg
  change: string; // change from the previous row, with its sign ("" for the first row)
  rate: number | null; // that change per day, in kg (null for the first row)
  pct: number | null; // the same, in % of the previous weight
};

const LEVEL_NAME = ["κανονική", "μεσαία", "μεγάλη"];

// The weight table: one column of rows. The Μεταβολή cells can be coloured by how large the daily change is.
export default function WeightTable({ rows, unitLabel }: { rows: WeightRow[]; unitLabel: string }) {
  const [marks, setMarks] = useState(true);
  const [mid, big] = CHANGE_LEVELS;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", margin: "0 0 8px" }}>
        <span className="muted small chglegend" hidden={!marks}>
          Ημερήσια μεταβολή (% του βάρους): <i className="chg0">κανονική &lt; {mid}%</i> <i className="chg1">μεσαία {mid}–{big}%</i>{" "}
          <i className="chg2">μεγάλη ≥ {big}%</i>
        </span>
        <button type="button" className="chartbtn" onClick={() => setMarks(!marks)} aria-pressed={marks} style={{ marginLeft: "auto" }}>
          {marks ? "Απόκρυψη χρωματισμού" : "Εμφάνιση χρωματισμού"}
        </button>
      </div>
      <div className="gridwrap" style={{ margin: 0 }}>
        <table className="grid wgrid" style={{ width: "auto", minWidth: 380 }}>
          <thead>
            <tr>
              <th>{unitLabel}</th>
              <th className="c">kg</th>
              <th className="c" title="Μεταβολή από την προηγούμενη μέτρηση">Μεταβολή</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const level = r.pct == null ? null : changeLevel(Math.abs(r.pct));
              return (
                <tr key={i}>
                  <td>{r.label}</td>
                  <td className="c">{r.value}</td>
                  <td
                    className={"c" + (marks && level != null ? ` chg${level}` : " muted")}
                    title={level != null ? `${Math.abs(r.rate!).toFixed(2)} kg/ημέρα (${Math.abs(r.pct!).toFixed(2)}%) · ${LEVEL_NAME[level]} μεταβολή` : undefined}
                  >
                    {r.change}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
