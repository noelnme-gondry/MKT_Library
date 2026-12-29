"use client";

import { useState } from "react";
import { inputBatchNumber, isDemoData } from "@/lib/dataOrigin";
import { useAppStore } from "@/store/useDataStore";
import { exampleGoal } from "./topicRoutes";
import { installGoalSummary, parseInstallGoal } from "./installGoal";

// Restore only the live import on a report round trip. No file contents,
// goals or project identifiers are written to navigation or saved storage.
const goals = new WeakMap();

export function useInstallGoal(values, csv, signature, scope, locale) {
  const project = useAppStore(s => values ? s.activeProjectId : null);
  const [edit, setEdit] = useState(null);
  if (!values || !csv?.raw?.length) return null;
  const rows = csv.raw;
  const demo = isDemoData(csv);
  const initial = demo ? String(exampleGoal()) : "";
  const key = JSON.stringify([inputBatchNumber(rows), initial, project, signature, scope]);
  const saved = edit?.key === key ? edit : goals.get(rows);
  const input = saved?.key === key ? saved.input : initial;
  const summary = installGoalSummary(values, input, locale);
  if (!summary) return null;
  function change(value) {
    const draft = { key, input: value };
    setEdit(draft);
    if (!value.trim() || parseInstallGoal(value)) goals.set(rows, draft);
    else goals.delete(rows);
  }
  return { ...summary, input, change };
}
