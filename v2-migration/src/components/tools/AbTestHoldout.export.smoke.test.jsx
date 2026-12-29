// @vitest-environment jsdom
import { expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import * as XLSX from "xlsx";
import { buildAnalysisExportPayload } from "@/lib/analysis-export/exportContract";
import { writeAnalysisWorkbook } from "@/lib/analysis-export/analysisWorkbook";
import { useAppStore } from "@/store/useDataStore";
import AbTestHoldout from "./AbTestHoldout";

const card = vi.hoisted(() => ({ props: null }));
vi.mock("@/components/ds/ResultActionCard", () => ({ default: props => { card.props = props; return null; } }));
beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState());
  card.props = null;
});

function open(locale, values) {
  const raw = values.map(([is_control,numerator,denominator], i) => ({arm_id:"arm"+i,is_control,numerator,denominator}));
  const headers = Object.keys(raw[0]);
  const csvData = {raw,headers,mapping:Object.fromEntries(headers.map(k=>[k,k])),fileName:"synthetic.csv"};
  useAppStore.setState({currentRouteId:"5-4",csvGroups:{...useAppStore.getState().csvGroups,experiment:csvData},csvData});
  const {container} = render(<AbTestHoldout locale={locale} />);
  fireEvent.click(screen.getAllByRole("tab")[1]);
  return container;
}

function workbook() {
  const addon = card.props.workbookExport();
  const payload = buildAnalysisExportPayload({...card.props,addon});
  return XLSX.read(writeAnalysisWorkbook(payload),{type:"array",cellFormula:true}).Sheets;
}

it.each(["ko","en"])("keeps Fisher and zero-baseline gaps in the workbook (%s)",locale=>{
  open(locale,[[1,0,10],[0,4,10]]);
  expect(card.props.stats.at(-1).label).toContain("Fisher");
  expect(card.props.stats.at(-1).value).toBe("0.0867");
  expect(card.props.headline).toMatch(/Inconclusive|보류/);
  const {AB_READOUT:table,AB_ARM_OUTPUT:arms} = workbook();
  expect(table.H2.f).toBe('IF(E2=0,"",F2/E2-1)');
  expect(table.K2.v).toBeCloseTo(0.0867,4);
  expect(table.L2.v).toBe("fisher");
  expect(table.M2.f).toBe("G2*100");
  expect(arms.E3?.v || "").toBe("");
  expect(arms.L3.v).toBe(40);
});

it("preserves the z formula for a non-sparse sample",()=>{
  open("en",[[1,100,1000],[0,120,1000]]);
  const table = workbook().AB_READOUT;
  expect(table.K2.f).toBe("ERFC(ABS(J2)/SQRT(2))");
  expect(table.L2.v).toBe("normal");
});

it("rejects repeated arms in a stored file before any report can be built",()=>{
  const view = open("en",[[1,100,1000],[0,125,1000],[1,100,1000],[0,125,1000]]);
  expect(view.querySelector("#ab-primary-panel [role=alert]")).toBeTruthy();
  expect(card.props).toBeNull();
});

it("shows individual absolute changes with Holm p-values and no invented relative changes",()=>{
  const view = open("en",[[1,0,1000],[0,10,1000],[0,0,1000]]);
  const table = view.querySelector("#s-readout-mass").textContent;
  expect(table).toContain("+1.00 pp");
  expect(table).toContain("Holm");
  expect(table).not.toMatch(/NaN|Infinity/);
  const output = workbook().AB_ARM_OUTPUT;
  expect(output.L3.v).toBe(1);
  expect(output.L4.v).toBe(0);
  expect(output.E4?.v ?? "").toBe("");
  expect(card.props.decisionReview).toBe(false);
});

it.each([["unknown",950,1000],["",950,1000],[0,100.9,1000],[0,100,1000.5],[1,100,1000]])("blocks invalid stored rows and export (%s, %s, %s)",(flag,x,n)=>{
  const view = open("ko",[[1,100,1000],[flag,x,n]]);
  expect(view.querySelector("#ab-primary-panel [role=alert]")).toBeTruthy();
  expect(view.querySelector("#ab-bar, #s-readout-mass, #s-readout-sig, #s-readout-chart")).toBeNull();
  expect(card.props).toBeNull();
});
