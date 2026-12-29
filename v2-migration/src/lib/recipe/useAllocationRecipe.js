"use client";
import { useMemo } from "react";
import { useSavedToolInput } from "@/lib/analysis-settings/useSavedToolInput";
import { useAppStore } from "@/store/useDataStore";
import { addStep, foldSteps, partitionForSync } from "./recipe";
import { ALLOCATION_OPTIONS, ALLOCATION_SPEC, allocationOptionStep, allocationOptionValue, legacyAllocationSteps } from "./allocationRecipe";
import { recipeVocabularyFor } from "./toolVocabulary";
import { resolveAllocationUnit } from "@/lib/efficiencyUnits";
import { convertBudgetPeriod } from "@/lib/budgetPlanner/budgetInput";
import { sourceCurrencyOf } from "@/utils/format";
const vocabulary = recipeVocabularyFor("5-3");
const EMPTY = [];
function initialSteps() {
  const state = useAppStore.getState();
  return state.savedSetupAppliedTool === "5-3" && state.savedSetupAppliedProject === state.activeProjectId ? legacyAllocationSteps(state.savedSetupAppliedInputs) : [];
}
// Commit the period and the device-only amount together, using the value at application time.
function withBudgetPeriod(steps, current, period, currency, fixedDaily) {
  const from = allocationOptionValue(current, "budgetPeriod");
  const raw = allocationOptionValue(current, "budget");
  const amount = convertBudgetPeriod(raw, from, period, currency, fixedDaily);
  const converted = amount === raw ? steps : addStep(steps, allocationOptionStep("budget", amount), vocabulary);
  return addStep(converted, allocationOptionStep("budgetPeriod", period), vocabulary);
}

export function useAllocationRecipe(csvData, currency = sourceCurrencyOf(csvData, "KRW")) {
  const [saved, setSteps] = useSavedToolInput("5-3", "recipeSteps", initialSteps, { migrate: legacyAllocationSteps });
  const steps = Array.isArray(saved) ? saved : EMPTY;
  const context = useMemo(() => ({ mappedFields: new Set(Object.values(csvData?.mapping || {})) }), [csvData?.mapping]);
  const spec = useMemo(() => ({ ...ALLOCATION_SPEC, metrics: [["install", "installs"], ["action", "actions"], ["roas", "revenue_d7"]].filter(([, field]) => context.mappedFields.has(field)).map(([key]) => key) }), [context]);
  const fold = useMemo(() => foldSteps(steps, vocabulary, spec, context), [steps, spec, context]);
  const values = Object.fromEntries(Object.keys(ALLOCATION_OPTIONS).map(key => [key, allocationOptionValue(fold.state, key)]));
  // 파일에 없는 단위로는 나눌 수 없다 — 채널 열이 없는 단일 매체 파일은 캠페인으로 나눈다(lib/efficiencyUnits).
  // 저장한 선택은 그대로 두고 화면에서만 내린다: 채널 열이 있는 파일을 다시 올리면 채널로 돌아간다.
  values.unitField = resolveAllocationUnit(values.unitField, context.mappedFields);
  // Preserve each structured input independently. Budget/view changes must not
  // invalidate observed rows or refit unchanged per-channel models.
  const controls = {
    ...values,
    analysisRange: useStableControl(values.analysisRange, "analysisRange"),
    groupModels: useStableControl(values.groupModels, "groupModels"),
    selectedCountries: useStableControl(values.selectedCountries, "selectedCountries"),
    selectedChannelsFilter: useStableControl(values.selectedChannelsFilter, "selectedChannelsFilter"),
    chartChannels: useStableControl(values.chartChannels, "chartChannels"),
    lowerChartCountries: useStableControl(values.lowerChartCountries, "lowerChartCountries"),
  };
  const setters = useMemo(() => Object.fromEntries(Object.keys(ALLOCATION_OPTIONS).map(key => [key, (next, fixedDaily) => setSteps(previous => {
      const option = ALLOCATION_OPTIONS[key];
      const current = foldSteps(previous, vocabulary, ALLOCATION_SPEC).state;
      const nextValue = typeof next === "function" ? next(controlValue(allocationOptionValue(current, key), option)) : next;
      if (key === "budgetPeriod") return withBudgetPeriod(previous, current, nextValue, currency, fixedDaily);
      return addStep(previous, allocationOptionStep(key, nextValue), vocabulary);
    })])), [setSteps, currency]);
  const field = key => [controls[key], setters[key]];
  const applyPreset = (incoming, fixedDaily) => setSteps(previous => {
    const { deviceOnly } = partitionForSync(previous, vocabulary);
    const { syncable } = partitionForSync(incoming, vocabulary);
    const merged = [...deviceOnly, ...syncable].reduce((out, step) => addStep(out, step, vocabulary), []);
    const current = foldSteps(previous, vocabulary, ALLOCATION_SPEC).state;
    const applied = foldSteps(merged, vocabulary, ALLOCATION_SPEC).state;
    // Older view-only presets have no period. Keep the local unit in that case.
    const period = applied.data.allocation?.budgetPeriod ?? allocationOptionValue(current, "budgetPeriod");
    return withBudgetPeriod(merged, current, period, currency, fixedDaily);
  });
  return { steps, setSteps, fold, field, controls, setters, applyPreset, vocabulary, spec };
}
// Conversion for React controls only; stored representation is always plain data.
function useStableControl(value, key) {
  const serialized = JSON.stringify(value);
  return useMemo(() => controlValue(JSON.parse(serialized), ALLOCATION_OPTIONS[key]), [serialized, key]);
}
function controlValue(value, option) { return option.list && value != null ? new Set(value) : value; }
