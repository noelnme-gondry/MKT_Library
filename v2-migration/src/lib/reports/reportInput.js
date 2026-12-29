import { inputBatchNumber, isDemoData } from "../dataOrigin";
import { productEventKey } from "../analytics";

// Report drafts live in memory. Never copy the gate's filename/headers into
// the block ID. The same imported array can also be remapped or re-denominated.
export function reportInputStamp(csv, gateSignature) {
  const batch = inputBatchNumber(csv?.raw);
  const inputOrigin = isDemoData(csv) ? "demo" : batch ? "user" : "unknown";
  return {
    inputOrigin,
    inputSignature: gateSignature ? `input:${batch ?? "none"}:${inputOrigin}:${productEventKey(gateSignature)}` : "",
  };
}

// Resolve status at read/export time. Never write a moving "current" flag
// back to the draft, or infer a legacy block's origin from today's file.
export function withReportInputStatus(block, csv, gateSignature) {
  let inputStatus = "unknown";
  if (csv?.raw?.length && block.inputSignature) {
    if (block.inputOrigin === "demo" || block.inputOrigin === "user") {
      const current = reportInputStamp(csv, gateSignature);
      inputStatus = block.inputSignature === current.inputSignature && block.inputOrigin === current.inputOrigin ? "current" : "earlier";
    } else if (!block.inputOrigin && block.inputSignature !== gateSignature) {
      inputStatus = "earlier";
    }
  }
  return { ...block, inputStatus };
}

export function reportInputLabel(block, locale) {
  const en = locale === "en";
  const source = block.inputOrigin === "demo" ? (en ? "Sample data" : "예시 데이터")
    : block.inputOrigin === "user" ? (en ? "User input" : "사용자 입력")
    : (en ? "Source unverified" : "출처 미확인");
  const status = block.inputStatus === "earlier" ? (en ? "Earlier input" : "이전 입력 결과")
    : block.inputStatus === "current" ? (en ? "Current input" : "현재 입력 결과")
    : (en ? "Freshness unverified" : "최신 여부 미확인");
  return source + " · " + status;
}
